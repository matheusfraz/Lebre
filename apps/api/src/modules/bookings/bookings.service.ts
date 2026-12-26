import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { reviewWindowEnd, visibleReview } from '../reviews/reviews.service';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { startOfBrasiliaDay } from '../../integrations/asaas/asaas-dates';
import { withPhotoUrl } from '../../integrations/supabase/photo-url';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { ConversationsService } from '../conversations/conversations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { nextNoQuoteStageAt, startByFor } from '../orders/deadlines';
import { CapacityService, TAKES_SLOT } from '../professionals/capacity.service';
import { RankingService } from '../ranking/ranking.service';
import { ListBookingsDto } from './dto/list-bookings.dto';
import { ReportIncidentDto } from './dto/report-incident.dto';
import { contestUntil } from './no-shows.service';
import type { Booking, Prisma } from '../../generated/prisma/client.js';
import type { BookingStatus } from '../../generated/prisma/enums.js';

const HOUR_MS = 3600_000;
const CLOSE_HOURS = BusinessRules.CLOSE_SERVICE_AFTER_MS / HOUR_MS;

/** From when either side can finish a service: the start of the booked day. Earlier, it would only free the professional's slot. */
export const finishFrom = (booking: { scheduledStart: Date }) => startOfBrasiliaDay(booking.scheduledStart);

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
        incidents: { where: { type: 'NO_SHOW' }, select: { status: true, createdAt: true, reviewedAt: true } },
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
    const { incidents, ...rest } = booking;
    const { client, professional } = booking;
    const noShow = incidents[0];
    const fell = booking.status === 'CANCELLED' || booking.status === 'NO_SHOW';
    const phoneOf = (phone: string | null, own: boolean) => (fell && !own ? null : phone);
    return {
      ...rest,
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
      finishFrom: finishFrom(booking),
      /** Set while the professional waits for the client: when the service is completed by itself. */
      answerUntil:
        booking.status === 'SCHEDULED' && booking.completedByProAt
          ? new Date(booking.completedByProAt.getTime() + BusinessRules.CLIENT_ANSWER_MS)
          : null,
      noShow: noShow ? { status: noShow.status, contestUntil: contestUntil(noShow) } : null,
      reviewUntil: reviewWindowEnd(booking, noShow),
      otherReviewed,
    };
  }

  /**
   * The professional finished: the slot is free at once, and the client has 3 days to disagree before the service is
   * completed by itself (`processAutoComplete`).
   */
  async markDone(pro: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.professionalId !== pro.id) throw new ForbiddenException('Not your booking');
    return this.update(booking, ['SCHEDULED'], async (tx, current) => {
      if (current.completedByProAt) return current;
      this.assertDayArrived(current);
      await this.notifications.enqueue(
        [booking.clientId],
        {
          type: 'booking.completed',
          title: 'O serviço terminou?',
          body: 'O profissional marcou como concluído. Confirme e dê sua nota',
          data: { bookingId: id },
        },
        tx,
      );
      return tx.booking.update({ where: { id }, data: { completedByProAt: new Date() } });
    });
  }

  /** The client finished: the service is completed, whether or not the professional said so. */
  async confirm(client: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.clientId !== client.id) throw new ForbiddenException('Not your booking');
    return this.update(booking, ['SCHEDULED'], (tx, current) => {
      this.assertDayArrived(current);
      return this.complete(current, tx);
    });
  }

  /**
   * "Ainda não terminou": the client answers, once per service, that it is not finished. The professional finishes again
   * when it is; the slot stays free meanwhile, so a client cannot hold the professional's schedule.
   */
  async notDone(client: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.clientId !== client.id) throw new ForbiddenException('Not your booking');
    return this.update(booking, ['SCHEDULED'], async (tx, current) => {
      if (!current.completedByProAt) throw new ConflictException('O profissional ainda não marcou este serviço como concluído.');
      if (current.notDoneAt) throw new ConflictException('Você já avisou uma vez que este serviço não tinha terminado.');
      await this.notifications.enqueue(
        [booking.professionalId],
        {
          type: 'booking.not_done',
          title: 'O cliente disse que ainda não terminou',
          body: 'Combine com ele pelo chat e conclua de novo quando terminar',
          data: { bookingId: id },
        },
        tx,
      );
      return tx.booking.update({ where: { id }, data: { completedByProAt: null, notDoneAt: new Date() } });
    });
  }

  /**
   * Client reports a problem. A no-show ends the service and reopens the order, even after the professional said it was
   * finished. Whether it counts against the professional is decided later (see `NoShowsService`).
   */
  async reportIncident(client: AuthUser, id: string, dto: ReportIncidentDto) {
    const booking = await this.find(id);
    if (booking.clientId !== client.id) throw new ForbiddenException('Not your booking');
    if (dto.type === 'NO_SHOW' && booking.scheduledStart > new Date()) {
      throw new BadRequestException('Só dá para avisar que o profissional não veio depois do horário marcado.');
    }

    let released: string[] = [];
    const reported = await this.update(booking, ['SCHEDULED'], async (tx) => {
      // One report of each type per booking (also a unique index).
      const before = await tx.incident.count({ where: { bookingId: id, type: dto.type } });
      if (before) throw new ConflictException('Você já avisou sobre este problema.');
      const status = dto.type === 'NO_SHOW' ? 'OPEN' : 'CONFIRMED';
      await tx.incident.create({ data: { professionalId: booking.professionalId, bookingId: id, type: dto.type, status } });
      if (dto.type === 'LATE') return tx.booking.findUniqueOrThrow({ where: { id } });

      const updated = await tx.booking.update({ where: { id }, data: { status: 'NO_SHOW' } });
      released = await this.reopenOrder(booking.orderId, tx);

      await this.notifications.enqueue(
        [booking.professionalId],
        {
          type: 'booking.no_show',
          title: 'O cliente avisou que você não veio',
          body: 'Se você foi, toque em "Eu fui" em até 24 horas. Sem resposta, conta como falta',
          data: { bookingId: id },
        },
        tx,
      );
      return updated;
    });
    this.ranking.announce(booking.orderId, released);
    return reported;
  }

  /**
   * Client cancels: the order is cancelled, and since the professional had already booked the time, it counts
   * in the client's history (shown to professionals with their next orders) and the professional can review them.
   * Payment is outside the app, so there is no fee. Professional cancels: the order goes back to open.
   * Not after the professional finished it once: from there on it is completed or missed.
   */
  async cancel(user: AuthUser, id: string, reason: string) {
    const booking = await this.find(id);
    this.assertParticipant(user, booking);
    let note: { users: string[]; message: unknown } | undefined;
    let released: string[] = [];
    const cancelled = await this.update(booking, ['SCHEDULED'], async (tx, current) => {
      if (current.completedByProAt || current.notDoneAt)
        throw new ConflictException('O profissional já marcou este serviço como concluído, então ele não pode mais ser cancelado.');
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

  /**
   * Hourly: no service stays booked forever. One the professional finished is completed 3 days later, and one nobody
   * touched 7 days after the booked time (or after the client said it was not finished yet). One that fails is logged
   * and does not hold the others.
   */
  async processAutoComplete(): Promise<number> {
    const due = await this.prisma.booking.findMany({ where: this.closable(), take: 500 });
    let completed = 0;
    for (const booking of due) {
      try {
        const done = await this.prisma.$transaction(async (tx) => {
          // The client may have confirmed or reported a problem since the query above.
          // Same lock order as update(): professional first, then booking.
          await this.capacity.lock(booking.professionalId, tx);
          const current = await this.lockBooking(booking.id, tx);
          if (!(await tx.booking.count({ where: { id: booking.id, ...this.closable() } }))) return false;
          await this.complete(current, tx, false);
          return true;
        });
        if (!done) continue;
        completed++;
        this.realtime.emitToUsers([booking.clientId, booking.professionalId], 'booking.updated', { bookingId: booking.id });
      } catch (error) {
        this.logger.error(`Automatic completion failed for service ${booking.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
    if (completed) this.notifications.sendSoon();
    return completed;
  }

  private closable(): Prisma.BookingWhereInput {
    const answered = new Date(Date.now() - BusinessRules.CLIENT_ANSWER_MS);
    const untouched = new Date(Date.now() - BusinessRules.CLOSE_SERVICE_AFTER_MS);
    return {
      status: 'SCHEDULED',
      OR: [
        { completedByProAt: { lte: answered } },
        { completedByProAt: null, scheduledStart: { lte: untouched }, OR: [{ notDoneAt: null }, { notDoneAt: { lte: untouched } }] },
      ],
    };
  }

  /**
   * Hourly: reminder the day before, a check-in soon after the booked time, and two more while nobody says the service
   * is finished (the next day, and the day before it is completed by itself). Each looks a few hours back, so an hour missed (the API restarting) is made up by the next one, and each goes out once per service.
   */
  async processReminders(): Promise<void> {
    const now = Date.now();
    const at = (hours: number) => new Date(now + hours * HOUR_MS);
    const tomorrow = await this.prisma.booking.findMany({
      where: { ...TAKES_SLOT, scheduledStart: { gt: at(21), lte: at(24) } },
    });
    for (const b of tomorrow) {
      // Booked less than a day before: the accept itself was the notice.
      if (b.scheduledStart.getTime() - b.createdAt.getTime() < 24 * HOUR_MS) continue;
      await this.remindOnce(b.id, [b.clientId, b.professionalId], 'Serviço amanhã', 'Lembrete: o serviço combinado é amanhã');
    }
    const late = await this.prisma.booking.findMany({
      where: { ...TAKES_SLOT, scheduledStart: { gt: at(-4), lte: at(-1) } },
    });
    for (const b of late) {
      await this.remindOnce(b.id, [b.clientId], 'O profissional chegou?', 'Se ele não apareceu, avise pelo app para reabrir o pedido');
    }
    const nextDay = await this.prisma.booking.findMany({
      where: { ...TAKES_SLOT, scheduledStart: { gt: at(-28), lte: at(-24) } },
    });
    for (const b of nextDay) {
      await this.remindOnce(b.id, [b.clientId, b.professionalId], 'O serviço já terminou?', 'Se já terminou, toque em Concluir serviço');
    }
    const closing = await this.prisma.booking.findMany({
      where: { ...TAKES_SLOT, scheduledStart: { gt: at(-CLOSE_HOURS + 20), lte: at(-CLOSE_HOURS + 24) } },
    });
    for (const b of closing) {
      await this.remindOnce(
        b.id,
        [b.clientId, b.professionalId],
        'Este serviço se encerra amanhã',
        'Ninguém disse se ele terminou. Abra o serviço se algo deu errado',
      );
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
    // The client who finished it is already on the review screen; the professional learns it from the notice.
    await this.notifications.enqueue(
      byClient ? [booking.professionalId] : [booking.clientId, booking.professionalId],
      {
        type: 'review.available',
        title: byClient ? 'O cliente concluiu o serviço' : 'Como foi o serviço?',
        body: 'Deixe sua avaliação',
        data: { bookingId: booking.id },
      },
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
    const { startWithinDays } = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { startWithinDays: true } });
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: 'OPEN',
        type: 'OPEN',
        noQuoteStage: 0,
        currentWave: 1,
        waveStartedAt: new Date(),
        startBy: startByFor(startWithinDays),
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

  private assertDayArrived(booking: Booking): void {
    if (finishFrom(booking) > new Date()) throw new BadRequestException('Só dá para concluir o serviço a partir do dia agendado.');
  }

  private assertParticipant(user: AuthUser, booking: { clientId: string; professionalId: string }): void {
    if (booking.clientId !== user.id && booking.professionalId !== user.id) {
      throw new ForbiddenException('Not your booking');
    }
  }
}
