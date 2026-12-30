import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { answerUntil, reviewUntil, visibleReview } from '../reviews/review-window';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { withPhotoUrl } from '../../integrations/supabase/photo-url';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { ConversationsService } from '../conversations/conversations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CapacityService } from '../professionals/capacity.service';
import { ListBookingsDto } from './dto/list-bookings.dto';
import { bookedDay, isLate } from './start-code';
import type { Booking, Prisma } from '../../generated/prisma/client.js';
import type { BookingStatus } from '../../generated/prisma/enums.js';

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;

const timeOf = (date: Date) => date.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly capacity: CapacityService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly conversations: ConversationsService,
    private readonly storage: SupabaseStorageService,
  ) {}

  /** With the names of both sides and the neighborhood, for the schedule of each one. The street comes with the service itself. */
  listMine(user: AuthUser, query: ListBookingsDto) {
    return this.prisma.booking.findMany({
      where: {
        ...(query.as === 'professional'
          ? { professionalId: user.id, clientId: query.withUserId }
          : { clientId: user.id, professionalId: query.withUserId }),
        status: query.status,
      },
      orderBy: { scheduledStart: 'desc' },
      skip: query.skip,
      take: query.pageSize,
      include: {
        client: { select: { name: true, deletedAt: true } },
        professional: { select: { user: { select: { name: true, deletedAt: true } } } },
        order: {
          select: { description: true, category: { select: { name: true, slug: true } }, address: { select: { neighborhood: true } } },
        },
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
        quote: { select: { amountCents: true, message: true, createdAt: true } },
        client: { select: { id: true, name: true, phone: true, photoPath: true, deletedAt: true } },
        professional: { select: { userId: true, user: { select: { name: true, phone: true, photoPath: true, deletedAt: true } } } },
        // Each side sees its own, and the other one once it shows.
        reviews: { where: { OR: [{ authorId: user.id }, visibleReview()] }, select: { authorId: true, stars: true, comment: true } },
        code: { select: { code: true } },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertParticipant(user, booking);
    // The chat between both sides, created with the quote, so the app can open it directly.
    const conversation = await this.prisma.conversation.findUnique({
      where: { clientId_professionalId: { clientId: booking.clientId, professionalId: booking.professionalId } },
      select: { id: true },
    });
    const { address, ...order } = booking.order;
    const { code, ...rest } = booking;
    const { client, professional } = booking;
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
      /** What the client gives the professional on arrival. Never sent to the professional: typing it is what proves they came. */
      startCode: user.id === booking.clientId && booking.status === 'SCHEDULED' && !booking.startedAt ? (code?.code ?? null) : null,
      answerUntil: answerUntil(booking),
      reviewUntil: reviewUntil(booking),
    };
  }

  /**
   * The professional arrived and typed the client's code: the service is under way for both. Only on the booked day, until
   * its last minute. After 5 wrong codes it takes a break, so nobody finds it by trying.
   */
  async start(pro: AuthUser, id: string, typed: string) {
    const booking = await this.find(id);
    if (booking.professionalId !== pro.id) throw new ForbiddenException('Not your booking');
    const result = await this.change(booking, ['SCHEDULED'], async (tx, current) => {
      if (current.startedAt) return { booking: current };
      const day = bookedDay(current.scheduledStart);
      const now = new Date();
      if (now < day.start) throw new BadRequestException('O código só vale no dia marcado.');
      if (now >= day.end) throw new BadRequestException('O dia deste serviço já passou.');
      const { code, tries, lockedUntil } = await tx.bookingCode.findUniqueOrThrow({ where: { bookingId: id } });
      if (lockedUntil && lockedUntil > now) return { lockedUntil };
      if (typed !== code) {
        const last = tries + 1 >= BusinessRules.START_CODE_TRIES;
        const until = last ? new Date(now.getTime() + BusinessRules.START_CODE_PAUSE_MS) : null;
        await tx.bookingCode.update({ where: { bookingId: id }, data: { tries: last ? 0 : tries + 1, lockedUntil: until } });
        return until ? { lockedUntil: until } : { wrong: true };
      }
      await this.notifications.enqueue(
        [booking.clientId],
        {
          type: 'booking.started',
          title: 'Serviço em andamento',
          body: `${await this.conversations.firstName(tx, pro.id)} digitou o código e começou`,
          data: { bookingId: id },
        },
        tx,
      );
      return { booking: await tx.booking.update({ where: { id }, data: { startedAt: now } }) };
    });
    // Answered only now: an error inside the transaction would undo the count of tries.
    if (result.lockedUntil)
      throw new HttpException(
        `Muitos códigos errados. Tente de novo às ${timeOf(result.lockedUntil).replace(':', 'h')}.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (!result.booking) throw new BadRequestException('Código errado. Confira os 4 números com o cliente.');
    return result.booking;
  }

  /**
   * The professional finished: the slot is free at once, and the client has 3 days to disagree before the service is
   * completed by itself (`processAutoComplete`).
   */
  async markDone(pro: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.professionalId !== pro.id) throw new ForbiddenException('Not your booking');
    return this.change(booking, ['SCHEDULED'], async (tx, current) => {
      if (current.completedByProAt) return current;
      this.assertStarted(current);
      await this.notifications.enqueue(
        [booking.clientId],
        {
          type: 'booking.completed',
          title: 'O serviço terminou?',
          body: `${await this.conversations.firstName(tx, pro.id)} marcou como concluído. Dê sua nota`,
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
    return this.change(booking, ['SCHEDULED'], (tx, current) => {
      return this.finish(current, tx);
    });
  }

  /** The client's word completes a service under way. Also what their review does (see `ReviewsService`), under the same locks. */
  finish(booking: Booking, tx: Tx, stars?: number) {
    this.assertStarted(booking);
    return this.complete(booking, tx, true, stars);
  }

  /** Tells who was rated. */
  async notifyReview(booking: Booking, authorId: string, stars: number, tx: Tx): Promise<void> {
    const target = authorId === booking.clientId ? booking.professionalId : booking.clientId;
    const body = `${await this.conversations.firstName(tx, authorId)} te deu ${stars} ${stars === 1 ? 'estrela' : 'estrelas'}`;
    await this.notifications.enqueue(
      [target],
      { type: 'review.received', title: 'Você recebeu uma avaliação', body, data: { bookingId: booking.id } },
      tx,
    );
  }

  /**
   * "Ainda não terminou": the service is under way again, and the professional finishes it when it is. The slot stays free
   * meanwhile, so a client cannot hold their schedule. The professional's review of the client is asked again at the end.
   */
  async notDone(client: AuthUser, id: string) {
    const booking = await this.find(id);
    if (booking.clientId !== client.id) throw new ForbiddenException('Not your booking');
    return this.change(booking, ['SCHEDULED'], async (tx, current) => {
      if (!current.completedByProAt) throw new ConflictException('O profissional ainda não marcou este serviço como concluído.');
      await tx.review.deleteMany({ where: { bookingId: id } });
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
   * Either side cancels, with a reason, before it starts or while it is under way. It weighs on who cancelled, except when
   * the professional is 30 minutes late: then the client cancels and it weighs on them. The order is cancelled, and the
   * client can reopen it. While the client is asked whether it finished, nobody cancels: it is finished or it is not.
   */
  async cancel(user: AuthUser, id: string, reason: string) {
    const booking = await this.find(id);
    this.assertParticipant(user, booking);
    let note: { users: string[]; message: unknown } | undefined;
    const cancelled = await this.change(booking, ['SCHEDULED'], async (tx, current) => {
      if (current.completedByProAt)
        throw new ConflictException('O profissional já marcou este serviço como concluído, então ele não pode mais ser cancelado.');
      const proIsLate = !current.startedAt && isLate(current.scheduledStart);
      const updated = await tx.booking.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelledById: user.id,
          cancelReason: reason.trim(),
          cancelledAt: new Date(),
          blamedId: proIsLate ? booking.professionalId : user.id,
        },
      });
      const other = user.id === booking.clientId ? booking.professionalId : booking.clientId;
      await this.notifications.enqueue(
        [other],
        { type: 'booking.cancelled', title: 'Serviço cancelado', body: reason.trim().slice(0, 120), data: { bookingId: id } },
        tx,
      );
      await tx.order.update({ where: { id: booking.orderId }, data: { status: 'CANCELLED' } });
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
    if (note) this.conversations.emitMessage(note.users, note.message);
    return cancelled;
  }

  /**
   * A banned person's booked services are cancelled, on both sides of the app, without weighing on anyone: whoever was
   * waiting is told, and their client can reopen the order. One the professional already finished is left to end as usual,
   * so it still can be rated. Runs inside the ban's transaction, which calls `afterCancelledForBan` once it commits.
   */
  async cancelForBan(tx: Tx, userId: string): Promise<{ booking: Booking; note: { users: string[]; message: unknown } }[]> {
    const due = { status: 'SCHEDULED', completedByProAt: null } as const;
    // Always in the same order, so two bans at once do not wait for each other.
    const bookings = await tx.booking.findMany({
      where: { ...due, OR: [{ clientId: userId }, { professionalId: userId }] },
      orderBy: [{ professionalId: 'asc' }, { id: 'asc' }],
      select: { id: true, professionalId: true },
    });
    for (const professionalId of new Set(bookings.map((b) => b.professionalId))) await this.capacity.lock(professionalId, tx);
    const cancelled = [];
    for (const { id } of bookings) {
      const current = await this.lockBooking(id, tx);
      if (current.status !== due.status || current.completedByProAt) continue;
      const booking = await tx.booking.update({
        where: { id },
        data: { status: 'CANCELLED', cancelReason: 'Esta pessoa não está mais no Lebre.', cancelledAt: new Date() },
      });
      await tx.order.update({ where: { id: booking.orderId }, data: { status: 'CANCELLED' } });
      const byClient = userId === booking.clientId;
      const who = byClient ? 'O cliente' : 'O profissional';
      await this.notifications.enqueue(
        [byClient ? booking.professionalId : booking.clientId],
        {
          type: 'booking.cancelled',
          title: 'Serviço cancelado pelo Lebre',
          body: `${who} não está mais no Lebre. ${byClient ? 'Isso não conta contra você' : 'Se ainda precisar, reabra o pedido'}`,
          data: { bookingId: id },
        },
        tx,
      );
      const note = await this.conversations.postEvent(tx, {
        clientId: booking.clientId,
        professionalId: booking.professionalId,
        authorId: userId,
        event: 'BOOKING_CANCELLED',
        text: `Serviço cancelado pelo Lebre: ${who.toLowerCase()} não está mais no aplicativo.`,
        orderId: booking.orderId,
        bookingId: id,
      });
      cancelled.push({ booking, note });
    }
    for (const professionalId of new Set(cancelled.map((c) => c.booking.professionalId))) await this.capacity.recompute(professionalId, tx);
    return cancelled;
  }

  afterCancelledForBan(cancelled: { booking: Booking; note: { users: string[]; message: unknown } }[]): void {
    this.conversations.emitMessages(cancelled.map((c) => c.note));
    for (const { booking: b } of cancelled)
      this.realtime.emitToUsers([b.clientId, b.professionalId], 'booking.updated', { bookingId: b.id });
  }

  // ---------------------------------------------------------------------------
  // Scheduled steps
  // ---------------------------------------------------------------------------

  /**
   * Every minute: a booked day that ended without the code. The service did not happen, which weighs on the professional
   * (they had all day to go, type it or cancel), and the client can reopen the order.
   */
  async processNotStarted(): Promise<number> {
    const due = { status: 'SCHEDULED', startedAt: null, scheduledStart: { lt: bookedDay(new Date()).start } } as const;
    return this.eachDue(due, async (booking, tx) => {
      await tx.booking.update({ where: { id: booking.id }, data: { status: 'NO_SHOW', blamedId: booking.professionalId } });
      await tx.order.update({ where: { id: booking.orderId }, data: { status: 'EXPIRED' } });
      await this.capacity.recompute(booking.professionalId, tx);
      const data = { bookingId: booking.id };
      const [title, type] = ['Serviço não realizado', 'booking.not_started'] as const;
      const [client, pro] = ['Se ainda precisar, reabra o pedido', 'Conta como serviço não cumprido'];
      const why = 'O código não foi digitado até 23h59.';
      await this.notifications.enqueue([booking.clientId], { type, title, body: `${why} ${client}`, data }, tx);
      await this.notifications.enqueue([booking.professionalId], { type, title, body: `${why} ${pro}`, data }, tx);
    });
  }

  /**
   * Hourly: no service stays under way forever. One the professional finished is completed 3 days later, and one nobody
   * finished 30 days after it started (or after the client last said it was not finished).
   */
  async processAutoComplete(): Promise<number> {
    const answered = new Date(Date.now() - BusinessRules.CLIENT_ANSWER_MS);
    const untouched = { lte: new Date(Date.now() - BusinessRules.CLOSE_SERVICE_AFTER_MS) };
    const due: Prisma.BookingWhereInput = {
      status: 'SCHEDULED',
      OR: [
        { completedByProAt: { lte: answered } },
        { completedByProAt: null, startedAt: untouched, OR: [{ notDoneAt: null }, { notDoneAt: untouched }] },
      ],
    };
    return this.eachDue(due, async (booking, tx) => {
      await this.complete(booking, tx, false);
    });
  }

  /**
   * Runs a scheduled step on each service that is due. It is locked and checked again first (same lock order as `change`):
   * someone may have acted since the search. One that fails is logged and does not hold the others.
   */
  private async eachDue(due: Prisma.BookingWhereInput, step: (booking: Booking, tx: Tx) => Promise<void>): Promise<number> {
    const bookings = await this.prisma.booking.findMany({ where: due, take: 500 });
    let done = 0;
    for (const { id, professionalId, clientId } of bookings) {
      try {
        const applied = await this.prisma.$transaction(async (tx) => {
          await this.capacity.lock(professionalId, tx);
          await RowLocks.booking(tx, id);
          const current = await tx.booking.findFirst({ where: { AND: [due, { id }] } });
          if (current) await step(current, tx);
          return !!current;
        });
        if (!applied) continue;
        done++;
        this.realtime.emitToUsers([clientId, professionalId], 'booking.updated', { bookingId: id });
      } catch (error) {
        this.logger.error(`Scheduled step failed for service ${id}`, error instanceof Error ? error.stack : String(error));
      }
    }
    if (done) this.notifications.sendSoon();
    return done;
  }

  /**
   * Every quarter of an hour (services are booked on the hour): what teaches both to use the code, on the booked day. At the
   * booked time, to the client when the professional is 30 minutes late, and a last call at 20h, or an hour after the
   * booked time when that is later. Each looks back, so a cycle missed is made up by the next one, and goes out once.
   */
  async processDayReminders(): Promise<void> {
    const now = Date.now();
    const today = bookedDay(new Date());
    const waiting = await this.prisma.booking.findMany({
      where: { status: 'SCHEDULED', startedAt: null, scheduledStart: { gte: today.start, lte: new Date(now) } },
    });
    const lastCallFrom = today.start.getTime() + BusinessRules.LAST_CODE_REMINDER_HOUR * HOUR_MS;
    for (const b of waiting) {
      const since = now - b.scheduledStart.getTime();
      if (now >= lastCallFrom && since >= HOUR_MS) {
        await this.remindOnce(
          b.id,
          [b.clientId],
          'Falta o código do serviço',
          'Se o profissional veio, passe o código para ele antes de 23h59',
        );
        await this.remindOnce(
          b.id,
          [b.professionalId],
          'Falta o código do serviço',
          'Digite até 23h59, ou conta como serviço não cumprido',
        );
      } else if (since >= BusinessRules.LATE_TOLERANCE_MS) {
        await this.remindOnce(
          b.id,
          [b.clientId],
          'O profissional chegou?',
          'Se não quiser esperar, pode cancelar sem perder na sua porcentagem',
        );
      } else {
        await this.remindOnce(b.id, [b.clientId], 'Está na hora do serviço', 'Passe o código quando o profissional chegar');
        await this.remindOnce(b.id, [b.professionalId], 'Está na hora do serviço', 'Peça o código ao cliente para começar');
      }
    }
  }

  /** Hourly: the day before a service, and once a week while one is under way and nobody says it is finished. */
  async processReminders(): Promise<void> {
    const now = Date.now();
    const at = (hours: number) => new Date(now + hours * HOUR_MS);
    const tomorrow = await this.prisma.booking.findMany({
      where: { status: 'SCHEDULED', startedAt: null, scheduledStart: { gt: at(21), lte: at(24) } },
    });
    for (const b of tomorrow) {
      // Booked less than a day before: the accept itself was the notice.
      if (b.scheduledStart.getTime() - b.createdAt.getTime() < DAY_MS) continue;
      await this.remindOnce(b.id, [b.clientId, b.professionalId], 'Serviço amanhã', 'Lembrete: o serviço combinado é amanhã');
    }
    const week = new Date(now - 7 * DAY_MS);
    const underWay = await this.prisma.booking.findMany({
      where: {
        status: 'SCHEDULED',
        completedByProAt: null,
        startedAt: { lte: week },
        OR: [{ notDoneAt: null }, { notDoneAt: { lte: week } }],
      },
    });
    for (const b of underWay) {
      const users = [b.clientId, b.professionalId];
      await this.remindOnce(b.id, users, 'O serviço já terminou?', 'Se já terminou, toque em Concluir serviço', week);
    }
  }

  /** Once per service, or once after `since`. */
  private async remindOnce(bookingId: string, userIds: string[], title: string, body: string, since?: Date): Promise<void> {
    const sent = await this.prisma.notification.count({
      where: { userId: { in: userIds }, title, data: { path: ['bookingId'], equals: bookingId }, createdAt: since && { gt: since } },
    });
    if (sent === 0) await this.notifications.enqueue(userIds, { type: 'booking.reminder', title, body, data: { bookingId } });
  }

  /** `stars`: the client completed it by reviewing, so the professional hears of the review, once, instead of the end. */
  private async complete(booking: Booking, tx: Tx, byClient = true, stars?: number) {
    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'COMPLETED', confirmedByClientAt: byClient ? new Date() : null, completedAt: new Date() },
    });
    await tx.order.update({ where: { id: booking.orderId }, data: { status: 'COMPLETED' } });
    await this.capacity.recompute(booking.professionalId, tx);
    // The professional may have reviewed while waiting for the client: it shows now.
    const { count: proReviewed } = await tx.review.updateMany({
      where: { bookingId: booking.id, revealAt: null },
      data: { revealAt: new Date() },
    });
    const title = byClient ? 'O cliente concluiu o serviço' : 'Serviço concluído';
    const notice = (body: string) => ({ type: 'review.available' as const, title, body, data: { bookingId: booking.id } });
    const invite = 'Deixe sua avaliação';
    if (stars) await this.notifyReview(booking, booking.clientId, stars, tx);
    else await this.notifications.enqueue([booking.professionalId], notice(proReviewed ? 'Veja como ficou' : invite), tx);
    // The client who finished it is already on the review screen.
    if (!byClient) await this.notifications.enqueue([booking.clientId], notice(invite), tx);
    return updated;
  }

  /**
   * Runs a change in a transaction, recomputes the professional's capacity and notifies both sides in real time.
   * The booking row is locked and its status checked again inside the transaction, so two actions at the same
   * moment (confirm and cancel, or a double tap) cannot both apply. `allowed`: the statuses it can start from (null: any).
   */
  async change<T>(booking: Booking, allowed: BookingStatus[] | null, fn: (tx: Tx, current: Booking) => Promise<T>): Promise<T> {
    const result = await this.prisma.$transaction(async (tx) => {
      await this.capacity.lock(booking.professionalId, tx);
      const current = await this.lockBooking(booking.id, tx);
      if (allowed && !allowed.includes(current.status))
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

  /** Only the code starts a service, and only one under way can be finished. */
  private assertStarted(booking: Booking): void {
    if (!booking.startedAt) throw new BadRequestException('O serviço começa quando o profissional digita o código do cliente.');
  }

  private assertParticipant(user: AuthUser, booking: { clientId: string; professionalId: string }): void {
    if (booking.clientId !== user.id && booking.professionalId !== user.id) {
      throw new ForbiddenException('Not your booking');
    }
  }
}
