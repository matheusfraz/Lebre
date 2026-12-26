import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { reviewWindowEnd, visibleReview } from '../reviews/reviews.service';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { withPhotoUrl } from '../../integrations/supabase/photo-url';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { ConversationsService } from '../conversations/conversations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { nextNoQuoteStageAt } from '../orders/deadlines';
import { CapacityService } from '../professionals/capacity.service';
import { RankingService } from '../ranking/ranking.service';
import { ListBookingsDto } from './dto/list-bookings.dto';
import { ReportIncidentDto } from './dto/report-incident.dto';
import type { Booking } from '../../generated/prisma/client.js';
import type { BookingStatus } from '../../generated/prisma/enums.js';

const HOUR_MS = 3600_000;

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly capacity: CapacityService,
    private readonly ranking: RankingService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly conversations: ConversationsService,
    private readonly storage: SupabaseStorageService,
  ) {}

  listMine(user: AuthUser, query: ListBookingsDto) {
    return this.prisma.booking.findMany({
      where: {
        ...(query.as === 'professional' ? { professionalId: user.id } : { clientId: user.id }),
        status: query.status,
      },
      orderBy: { scheduledStart: 'desc' },
      skip: query.skip,
      take: query.pageSize,
      include: {
        order: { select: { description: true, category: { select: { name: true, slug: true } } } },
        quote: { select: { amountCents: true } },
      },
    });
  }

  /**
   * Both sides see the full address and the phones once the booking exists. After it is cancelled or missed, the
   * professional is left with the neighborhood only (the order says the same) and neither side with the other's phone.
   */
  async getById(user: AuthUser, id: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        order: { include: { address: true, category: true } },
        quote: true,
        client: { select: { id: true, name: true, phone: true, photoPath: true, deletedAt: true } },
        professional: { select: { userId: true, user: { select: { name: true, phone: true, photoPath: true, deletedAt: true } } } },
        // Blind reviews: each side sees its own, and the other one only once it is revealed.
        reviews: { where: { OR: [{ authorId: user.id }, visibleReview()] }, select: { authorId: true, stars: true } },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertParticipant(user, booking);
    // The chat between both sides, created with the quote, so the app can open it directly.
    const conversation = await this.prisma.conversation.findUnique({
      where: { clientId_professionalId: { clientId: booking.clientId, professionalId: booking.professionalId } },
      select: { id: true },
    });
    // Whether the other side already reviewed (without its stars), so the app can say "it shows when you review too".
    const otherReviewed = !!(await this.prisma.review.count({ where: { bookingId: id, authorId: { not: user.id } } }));
    const { address, ...order } = booking.order;
    const { client, professional } = booking;
    const fell = booking.status === 'CANCELLED' || booking.status === 'NO_SHOW';
    const phoneOf = (phone: string | null, own: boolean) => (fell && !own ? null : phone);
    return {
      ...booking,
      order: {
        ...order,
        address: fell && user.id !== booking.clientId ? { neighborhood: address.neighborhood, city: address.city } : address,
      },
      client: { ...withPhotoUrl(this.storage, client), phone: phoneOf(client.phone, user.id === client.id) },
      professional: {
        ...professional,
        user: {
          ...withPhotoUrl(this.storage, professional.user),
          phone: phoneOf(professional.user.phone, user.id === professional.userId),
        },
      },
      conversationId: conversation?.id ?? null,
      reviewUntil: reviewWindowEnd(booking),
      otherReviewed,
    };
  }

  async start(pro: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.professionalId !== pro.id) throw new ForbiddenException('Not your booking');
    return this.update(booking, ['SCHEDULED'], async (tx) => {
      await tx.order.update({ where: { id: booking.orderId }, data: { status: 'IN_PROGRESS' } });
      return tx.booking.update({ where: { id }, data: { status: 'IN_PROGRESS', startedAt: new Date() } });
    });
  }

  /** The professional marks the job as done; the client confirms (or it auto-confirms after 7 days). */
  async markDone(pro: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.professionalId !== pro.id) throw new ForbiddenException('Not your booking');
    return this.update(booking, ['IN_PROGRESS'], async (tx, current) => {
      if (current.completedByProAt) return current;
      await this.notifications.enqueue(
        [booking.clientId],
        { type: 'booking.completed', title: 'Serviço concluído?', body: 'Confirme se o serviço foi feito', data: { bookingId: id } },
        tx,
      );
      return tx.booking.update({ where: { id }, data: { completedByProAt: new Date() } });
    });
  }

  async confirm(client: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.clientId !== client.id) throw new ForbiddenException('Not your booking');
    return this.update(booking, ['SCHEDULED', 'IN_PROGRESS'], (tx) => this.complete(booking, tx));
  }

  /**
   * Client reports a problem. A no-show reopens the order; two no-shows in 30 days
   * suspend the professional from open orders for 7 days.
   */
  async reportIncident(client: AuthUser, id: string, dto: ReportIncidentDto) {
    const booking = await this.find(id);
    if (booking.clientId !== client.id) throw new ForbiddenException('Not your booking');
    if (dto.type === 'NO_SHOW' && booking.scheduledStart > new Date()) {
      throw new BadRequestException('Só dá para avisar que o profissional não veio depois do horário marcado.');
    }

    const allowed: BookingStatus[] = dto.type === 'NO_SHOW' ? ['SCHEDULED'] : ['SCHEDULED', 'IN_PROGRESS'];
    let released: string[] = [];
    const reported = await this.update(booking, allowed, async (tx) => {
      // One report of each type per booking (also a unique index).
      const before = await tx.incident.count({ where: { bookingId: id, type: dto.type } });
      if (before) throw new ConflictException('Você já avisou sobre este problema.');
      await tx.incident.create({ data: { professionalId: booking.professionalId, bookingId: id, type: dto.type } });
      if (dto.type === 'LATE') return tx.booking.findUniqueOrThrow({ where: { id } });

      const updated = await tx.booking.update({ where: { id }, data: { status: 'NO_SHOW' } });
      released = await this.reopenOrder(booking.orderId, tx);

      const recent = await tx.incident.count({
        where: {
          professionalId: booking.professionalId,
          type: 'NO_SHOW',
          createdAt: { gte: new Date(Date.now() - BusinessRules.NO_SHOW_WINDOW_MS) },
        },
      });
      if (recent >= BusinessRules.NO_SHOWS_TO_SUSPEND) {
        await tx.professionalProfile.update({
          where: { userId: booking.professionalId },
          data: { suspendedUntil: new Date(Date.now() + BusinessRules.SUSPENSION_MS) },
        });
        await this.notifications.enqueue(
          [booking.professionalId],
          {
            type: 'professional.suspended',
            title: 'Você foi suspenso por 7 dias',
            body: 'Duas faltas em 30 dias tiram você dos pedidos abertos',
            data: {},
          },
          tx,
        );
      }
      return updated;
    });
    this.ranking.announce(booking.orderId, released);
    return reported;
  }

  /**
   * Client cancels: the order is cancelled, and since the professional had already booked the time, it counts
   * in the client's history (shown to professionals with their next orders) and the professional can review them.
   * Payment is outside the app, so there is no fee. Professional cancels: the order goes back to open.
   */
  async cancel(user: AuthUser, id: string, reason: string) {
    const booking = await this.find(id);
    this.assertParticipant(user, booking);
    let note: { users: string[]; message: unknown } | undefined;
    let released: string[] = [];
    const cancelled = await this.update(booking, ['SCHEDULED'], async (tx) => {
      const updated = await tx.booking.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledById: user.id, cancelReason: reason.trim(), cancelledAt: new Date() },
      });
      const other = user.id === booking.clientId ? booking.professionalId : booking.clientId;
      await this.notifications.enqueue(
        [other],
        { type: 'booking.cancelled', title: 'Serviço cancelado', body: reason.trim().slice(0, 120), data: { bookingId: id } },
        tx,
      );
      if (user.id === booking.clientId) {
        await tx.order.update({ where: { id: booking.orderId }, data: { status: 'CANCELLED' } });
      } else {
        released = await this.reopenOrder(booking.orderId, tx);
      }
      // Who cancelled and why stay in the chat between both sides.
      note = await this.conversations.postEvent(tx, {
        clientId: booking.clientId,
        professionalId: booking.professionalId,
        authorId: user.id,
        event: 'BOOKING_CANCELLED',
        text: `Serviço cancelado por ${await this.conversations.firstName(tx, user.id)}. Motivo: ${reason.trim()}`,
        orderId: booking.orderId,
        bookingId: id,
      });
      return updated;
    });
    this.ranking.announce(booking.orderId, released);
    if (note) this.conversations.emitMessage(note.users, note.message);
    return cancelled;
  }

  // ---------------------------------------------------------------------------
  // Scheduled steps
  // ---------------------------------------------------------------------------

  /** Daily: bookings marked done by the professional and not answered in 7 days are completed. One that fails is logged and does not hold the others. */
  async processAutoConfirm(): Promise<number> {
    const due = await this.prisma.booking.findMany({
      where: {
        status: 'IN_PROGRESS',
        confirmedByClientAt: null,
        completedByProAt: { lte: new Date(Date.now() - BusinessRules.AUTO_CONFIRM_AFTER_MS) },
      },
      take: 500,
    });
    let completed = 0;
    for (const booking of due) {
      try {
        const done = await this.prisma.$transaction(async (tx) => {
          // The client may have confirmed or reported a problem since the query above.
          // Same lock order as update(): professional first, then booking.
          await this.capacity.lock(booking.professionalId, tx);
          const current = await this.lockBooking(booking.id, tx);
          if (current.status !== 'IN_PROGRESS' || current.confirmedByClientAt) return false;
          await this.complete(current, tx, false);
          return true;
        });
        if (!done) continue;
        completed++;
        this.realtime.emitToUsers([booking.clientId, booking.professionalId], 'booking.updated', { bookingId: booking.id });
      } catch (error) {
        this.logger.error(`Automatic confirmation failed for service ${booking.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
    return completed;
  }

  /**
   * Hourly: reminder the day before, and a check-in when the start time has passed without a start. Each looks a few hours
   * back, so an hour missed (the API restarting) is made up by the next one, and each goes out once per service.
   */
  async processReminders(): Promise<void> {
    const now = Date.now();
    const at = (hours: number) => new Date(now + hours * HOUR_MS);
    const tomorrow = await this.prisma.booking.findMany({
      where: { status: 'SCHEDULED', scheduledStart: { gt: at(21), lte: at(24) } },
    });
    for (const b of tomorrow) {
      // Booked less than a day before: the accept itself was the notice.
      if (b.scheduledStart.getTime() - b.createdAt.getTime() < 24 * HOUR_MS) continue;
      await this.remindOnce(b.id, [b.clientId, b.professionalId], 'Serviço amanhã', 'Lembrete: o serviço combinado é amanhã');
    }
    const late = await this.prisma.booking.findMany({
      where: { status: 'SCHEDULED', scheduledStart: { gt: at(-4), lte: at(-1) } },
    });
    for (const b of late) {
      await this.remindOnce(b.id, [b.clientId], 'O profissional chegou?', 'Se ele não apareceu, avise pelo app para reabrir o pedido');
    }
  }

  private async remindOnce(bookingId: string, userIds: string[], title: string, body: string): Promise<void> {
    const sent = await this.prisma.notification.count({
      where: { userId: { in: userIds }, title, data: { path: ['bookingId'], equals: bookingId } },
    });
    if (sent === 0) await this.notifications.enqueue(userIds, { type: 'booking.reminder', title, body, data: { bookingId } });
  }

  private async complete(booking: Booking, tx: Tx, byClient = true) {
    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'COMPLETED', confirmedByClientAt: byClient ? new Date() : null, completedAt: new Date() },
    });
    await tx.order.update({ where: { id: booking.orderId }, data: { status: 'COMPLETED' } });
    await this.capacity.recompute(booking.professionalId, tx);
    await this.notifications.enqueue(
      [booking.clientId, booking.professionalId],
      { type: 'review.available', title: 'Como foi o serviço?', body: 'Deixe sua avaliação', data: { bookingId: booking.id } },
      tx,
    );
    return updated;
  }

  /**
   * The professional cancelled or did not show up: the order is open again, with a new first wave (the 2 h before
   * the second wave count again). Professionals who had quoted it before can send a new quote, except the one
   * who had this service. Answers who was told, to `announce` after the commit.
   */
  private async reopenOrder(orderId: string, tx: Tx): Promise<string[]> {
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: 'OPEN',
        type: 'OPEN',
        noQuoteStage: 0,
        currentWave: 1,
        waveStartedAt: new Date(),
        nextStageAt: nextNoQuoteStageAt(0),
      },
    });
    return this.ranking.releaseFirstWave(orderId, tx);
  }

  /**
   * Runs a change in a transaction, recomputes the professional's capacity and notifies both sides in real time.
   * The booking row is locked and its status checked again inside the transaction, so two actions at the same
   * moment (confirm and cancel, or a double tap) cannot both apply.
   */
  private async update<T>(booking: Booking, allowed: BookingStatus[], fn: (tx: Tx, current: Booking) => Promise<T>): Promise<T> {
    const result = await this.prisma.$transaction(async (tx) => {
      await this.capacity.lock(booking.professionalId, tx);
      const current = await this.lockBooking(booking.id, tx);
      if (!allowed.includes(current.status))
        throw new ConflictException('Este serviço mudou enquanto isso. Atualize a tela e tente de novo.');
      const r = await fn(tx, current);
      await this.capacity.recompute(booking.professionalId, tx);
      return r;
    });
    this.notifications.sendSoon();
    this.realtime.emitToUsers([booking.clientId, booking.professionalId], 'booking.updated', { bookingId: booking.id });
    return result;
  }

  private async lockBooking(id: string, tx: Tx): Promise<Booking> {
    await RowLocks.booking(tx, id);
    return tx.booking.findUniqueOrThrow({ where: { id } });
  }

  private async find(id: string): Promise<Booking> {
    const booking = await this.prisma.booking.findUnique({ where: { id } });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  private assertParticipant(user: AuthUser, booking: { clientId: string; professionalId: string }): void {
    if (booking.clientId !== user.id && booking.professionalId !== user.id) {
      throw new ForbiddenException('Not your booking');
    }
  }
}
