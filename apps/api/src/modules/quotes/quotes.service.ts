import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { withPhotoUrl } from '../../integrations/supabase/photo-url';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { ConversationsService } from '../conversations/conversations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { keptPercentOf } from '../bookings/kept-services';
import { newStartCode } from '../bookings/start-code';
import { CapacityService } from '../professionals/capacity.service';
import { assertTakesNewWork } from '../professionals/takes-work';
import { RankingService } from '../ranking/ranking.service';
import { shownMetrics } from '../ranking/shown-rating';
import { isBlockedBetween, notBlockedBy } from '../safety/blocks';
import { goodStanding } from '../sanctions/account-standing';
import { AcceptQuoteDto } from './dto/accept-quote.dto';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { nextNoQuoteStageAt } from '../orders/deadlines';
import { reopenIfNoQuotes } from './reopen-order';
import { isStaleQuote } from './stale-quote';
import { servicesAt, withOpenStarts } from './starts';
import { isUniqueViolation } from '../../database/prisma-errors';

const ACTIVE_QUOTE = ['SENT', 'PAUSED'] as const;

const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: cents % 100 ? 2 : 0 });

/** "29/12", in Brasília. */
const formatDay = (date: Date) => date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
/** "29/12 às 9h" or "29/12 às 9h30", in Brasília. */
const formatStart = (date: Date) => {
  const [hour, minute] = date.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: 'numeric', minute: '2-digit' }).split(':');
  return `${formatDay(date)} às ${Number(hour)}h${minute === '00' ? '' : minute}`;
};

@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capacity: CapacityService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly conversations: ConversationsService,
    private readonly storage: SupabaseStorageService,
    private readonly ranking: RankingService,
  ) {}

  /** Max 5 active quotes per order, checked with a row lock so two professionals can't take the 5th slot. */
  async create(pro: AuthUser, orderId: string, { starts, ...dto }: CreateQuoteDto) {
    const quote = await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOrder(orderId, tx);
      if (!['OPEN', 'NEGOTIATING'].includes(order.status)) throw new BadRequestException('Este pedido não recebe mais orçamentos.');
      if (order.clientId === pro.id) throw new BadRequestException('Você não pode mandar orçamento para o seu próprio pedido.');

      const visible = await tx.orderVisibility.findUnique({
        where: { orderId_professionalId: { orderId, professionalId: pro.id } },
      });
      if (!visible || (await isBlockedBetween(tx, pro.id, order.clientId)))
        throw new ForbiddenException('Este pedido não está disponível para você.');
      // Who refused a direct order does not quote it after the client opens it to everyone.
      if (order.declinedAt && order.targetProfessionalId === pro.id) throw new ForbiddenException('Você recusou este pedido.');
      if (order.startBy && starts.some((start) => start > order.startBy!))
        throw new BadRequestException(`O cliente quer o serviço até ${formatDay(order.startBy)}. Escolha dias dentro do prazo.`);
      if (order.type === 'OPEN' && pro.suspended) throw new ForbiddenException('Você está suspenso dos pedidos abertos.');

      // Also for a direct order that arrived before the subscription ended: without it, it can only be refused.
      await assertTakesNewWork(tx, pro.id);
      // Locked, so a client taking the last slot at this moment either pauses this quote too or stops it here.
      await this.capacity.lock(pro.id, tx);
      const profile = await tx.professionalProfile.findUniqueOrThrow({ where: { userId: pro.id } });
      if (profile.status !== 'AVAILABLE')
        throw new BadRequestException('Sua agenda está cheia. Conclua um serviço para mandar novos orçamentos.');

      const [booked] = await servicesAt(tx, pro.id, starts);
      if (booked)
        throw new ConflictException(`Você já tem um serviço agendado para ${formatStart(booked.scheduledStart)}. Tire esse horário.`);

      // One quote per professional per order (also a unique index), whatever its status. Only a quote from
      // before the order was reopened, or left without a day and hour to pick, gives way: the new quote takes its place.
      const mine = await tx.quote.findUnique({ where: { orderId_professionalId: { orderId, professionalId: pro.id } } });
      if (mine && !isStaleQuote(mine, order)) throw new ConflictException('Você já enviou um orçamento para este pedido.');

      const active = await tx.quote.count({ where: { orderId, status: { in: [...ACTIVE_QUOTE] } } });
      if (active >= BusinessRules.MAX_QUOTES_PER_ORDER) throw new ConflictException('Este pedido já recebeu 5 orçamentos.');

      // Another time for the same order is not a new answer: the response time counts from the first one.
      const createdAt = mine?.status === 'EXPIRED' && mine.createdAt >= order.waveStartedAt ? mine.createdAt : new Date();
      const options = starts.map((start) => ({ start }));
      const created = mine
        ? await tx.quote.update({
            where: { id: mine.id },
            data: { ...dto, message: dto.message ?? null, status: 'SENT', createdAt, starts: { deleteMany: {}, create: options } },
          })
        : await tx.quote
            .create({ data: { ...dto, orderId, professionalId: pro.id, starts: { create: options } } })
            .catch((error: unknown) => {
              if (isUniqueViolation(error)) throw new ConflictException('Você já enviou um orçamento para este pedido.');
              throw error;
            });
      await tx.order.update({
        where: { id: orderId },
        data: { status: 'NEGOTIATING', nextStageAt: null, expiresAt: order.type === 'DIRECT' ? null : undefined },
      });
      await tx.conversation.upsert({
        where: { clientId_professionalId: { clientId: order.clientId, professionalId: pro.id } },
        create: { orderId, clientId: order.clientId, professionalId: pro.id },
        update: { orderId },
      });
      const proUser = await tx.user.findUniqueOrThrow({ where: { id: pro.id }, select: { name: true } });
      const note = await this.conversations.postEvent(tx, {
        clientId: order.clientId,
        professionalId: pro.id,
        authorId: pro.id,
        event: 'QUOTE_SENT',
        text: `${await this.conversations.firstName(tx, pro.id)} enviou um orçamento de ${formatBRL(dto.amountCents)}.`,
        orderId,
      });
      await this.notifications.enqueue(
        [order.clientId],
        {
          type: 'quote.created',
          title: 'Novo orçamento',
          body: `${proUser.name ?? 'Um profissional'} enviou um orçamento de ${formatBRL(dto.amountCents)}`,
          data: { orderId, quoteId: created.id },
        },
        tx,
      );
      return { ...created, starts, clientId: order.clientId, note };
    });

    this.notifications.sendSoon();
    const { clientId, note, ...result } = quote;
    this.conversations.emitMessage(note.users, note.message);
    this.realtime.emitToUsers([clientId], 'quote.created', { orderId, quoteId: result.id });
    return result;
  }

  /** The client sees every quote; a professional sees only their own. */
  async listMine(pro: AuthUser) {
    const quotes = await this.prisma.quote.findMany({
      where: { professionalId: pro.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        order: {
          select: {
            id: true,
            type: true,
            status: true,
            description: true,
            category: { select: { name: true, slug: true } },
            // Only the client's name and photo: phone and full address stay hidden until a booking exists.
            client: { select: { name: true, photoPath: true, deletedAt: true } },
          },
        },
        // An accepted quote whose service was cancelled or missed is no longer good news.
        booking: { select: { status: true, scheduledStart: true } },
        starts: true,
      },
    });
    const shown = await withOpenStarts(this.prisma, quotes);
    return shown.map((q) => ({ ...q, order: { ...q.order, client: withPhotoUrl(this.storage, q.order.client) } }));
  }

  async listForOrder(user: AuthUser, orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { clientId: true } });
    if (!order) throw new NotFoundException('Order not found');
    const isClient = order.clientId === user.id;
    const stored = await this.prisma.quote.findMany({
      // A professional the client blocked disappears from the order, except the one hired for it.
      where: {
        orderId,
        ...(isClient ? { OR: [{ status: 'ACCEPTED' }, { professional: { user: notBlockedBy(user.id) } }] } : { professionalId: user.id }),
      },
      orderBy: { createdAt: 'asc' },
      include: {
        professional: {
          select: {
            userId: true,
            verifiedAt: true,
            user: { select: { name: true, photoPath: true, deletedAt: true } },
            metrics: { select: { adjustedRating: true, ratingCount: true } },
          },
        },
        booking: { select: { status: true, scheduledStart: true } },
        starts: true,
      },
    });
    const quotes = await withOpenStarts(this.prisma, stored);
    const kept = await Promise.all(quotes.map((q) => keptPercentOf(this.prisma, 'professional', q.professionalId)));
    return quotes.map((q, i) => ({
      ...q,
      professional: {
        ...q.professional,
        keptPercent: kept[i],
        user: withPhotoUrl(this.storage, q.professional.user),
        metrics: shownMetrics(q.professional.metrics),
      },
    }));
  }

  /**
   * Accepting closes the order, rejects the other quotes and books the day and hour the client picked in this one. The
   * professional's subscription is not checked: a quote sent while it was active is worth the same after it ends.
   */
  async accept(client: AuthUser, quoteId: string, { start }: AcceptQuoteDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const { orderId } = await this.findQuote(quoteId, tx);
      const order = await this.lockOrder(orderId, tx);
      // Read again with the order locked: while this waited, the quote may have been withdrawn, rejected or sent anew.
      const quote = await this.findQuote(quoteId, tx);
      if (order.clientId !== client.id) throw new ForbiddenException('Not your order');
      if (!['OPEN', 'NEGOTIATING'].includes(order.status)) throw new BadRequestException('Este pedido já foi encerrado.');
      if (quote.status === 'EXPIRED')
        throw new BadRequestException('Os horários deste orçamento não estão mais livres. O profissional pode mandar novos.');
      if (quote.status !== 'SENT') throw new BadRequestException('Este orçamento não pode ser aceito agora.');
      if (!quote.starts.some((s) => s.start.getTime() === start.getTime()))
        throw new BadRequestException('Escolha um dos horários do orçamento.');
      if (start <= new Date()) throw new BadRequestException('Esse horário já passou.');
      if (await isBlockedBetween(tx, client.id, quote.professionalId))
        throw new ForbiddenException('Você não pode contratar este profissional.');
      // Their quotes were withdrawn with the suspension or ban: this is for one of the two that happened a moment ago.
      if (await tx.user.count({ where: { id: { in: [client.id, quote.professionalId] }, NOT: goodStanding() } }))
        throw new BadRequestException('Este orçamento não pode ser aceito agora.');

      await this.capacity.lock(quote.professionalId, tx);
      if (!(await this.capacity.hasFreeSlot(quote.professionalId, tx))) {
        throw new ConflictException('Este profissional está com a agenda cheia agora. Tente mais tarde ou escolha outro orçamento.');
      }
      if ((await servicesAt(tx, quote.professionalId, [start])).length)
        throw new ConflictException('O profissional acabou de agendar outro serviço nesse horário.');

      await tx.quote.update({ where: { id: quoteId }, data: { status: 'ACCEPTED' } });
      const others = await tx.quote.findMany({
        where: { orderId: order.id, id: { not: quoteId }, status: { in: [...ACTIVE_QUOTE] } },
        select: { professionalId: true },
      });
      await tx.quote.updateMany({
        where: { orderId: order.id, id: { not: quoteId }, status: { in: [...ACTIVE_QUOTE] } },
        data: { status: 'REJECTED' },
      });
      await tx.order.update({ where: { id: order.id }, data: { status: 'CLOSED', nextStageAt: null, expiresAt: null } });
      const booking = await tx.booking.create({
        data: {
          orderId: order.id,
          quoteId,
          professionalId: quote.professionalId,
          clientId: client.id,
          scheduledStart: start,
          code: { create: { code: newStartCode() } },
        },
      });
      await this.capacity.recompute(quote.professionalId, tx);
      // The accepted quote shows up in the chat as a service card that follows the booking status.
      const chat = await this.conversations.postBookingMessage(tx, {
        id: booking.id,
        orderId: order.id,
        clientId: client.id,
        professionalId: quote.professionalId,
        amountCents: quote.amountCents,
      });

      await this.notifications.enqueue(
        [quote.professionalId],
        {
          type: 'quote.accepted',
          title: 'Seu orçamento foi aceito',
          body: 'Veja o endereço. No dia, peça o código ao cliente para começar',
          data: { orderId: order.id, bookingId: booking.id },
        },
        tx,
      );
      await this.notifications.enqueue(
        others.map((o) => o.professionalId),
        {
          type: 'quote.rejected',
          title: 'Orçamento não escolhido',
          body: 'O cliente escolheu outro profissional',
          data: { orderId: order.id },
        },
        tx,
      );
      // The other clients this professional offered the same hour to: it is not there to pick any more.
      const sameStart = await tx.quote.findMany({
        where: { professionalId: quote.professionalId, status: { in: [...ACTIVE_QUOTE] }, starts: { some: { start } } },
        select: { orderId: true, order: { select: { clientId: true } } },
      });
      return { booking, chat, sameStart, notify: [quote.professionalId, ...others.map((o) => o.professionalId)] };
    });

    this.notifications.sendSoon();
    this.realtime.emitToUsers(result.notify, 'quote.updated', { bookingId: result.booking.id });
    for (const { orderId, order } of result.sameStart) this.realtime.emitToUsers([order.clientId], 'quote.updated', { orderId });
    this.conversations.emitMessage(result.chat.users, result.chat.message);
    return result.booking;
  }

  async reject(client: AuthUser, quoteId: string) {
    const quote = await this.findQuote(quoteId);
    if (quote.order.clientId !== client.id) throw new ForbiddenException('Not your order');
    const updated = await this.closeQuote(quoteId, quote, 'REJECTED', client.id);
    this.realtime.emitToUsers([quote.professionalId], 'quote.updated', { quoteId });
    return updated;
  }

  /**
   * "Não gostei de nenhum": with the 5 places of an open order taken, the client refuses every quote at once and the
   * order looks for others. Below 5 there is nothing to do: more quotes can still come. Who was refused is not told
   * about the order again; the other professionals of the city are, also the ones who had seen it with no place left.
   */
  async dismissAll(client: AuthUser, orderId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOrder(orderId, tx);
      if (order.clientId !== client.id) throw new ForbiddenException('Not your order');
      if (order.type !== 'OPEN' || !['OPEN', 'NEGOTIATING'].includes(order.status))
        throw new BadRequestException('Este pedido não pode mais trocar os orçamentos.');
      const quotes = await tx.quote.findMany({
        where: { orderId, status: { in: [...ACTIVE_QUOTE] } },
        select: { id: true, professionalId: true },
      });
      if (quotes.length < BusinessRules.MAX_QUOTES_PER_ORDER)
        throw new BadRequestException('Este pedido já tem lugar para novos orçamentos.');

      await tx.quote.updateMany({ where: { id: { in: quotes.map((q) => q.id) } }, data: { status: 'REJECTED' } });
      await tx.order.update({ where: { id: orderId }, data: { status: 'OPEN', noQuoteStage: 0, nextStageAt: nextNoQuoteStageAt(0) } });
      const text = `${await this.conversations.firstName(tx, client.id)} recusou o orçamento.`;
      const notes = [];
      for (const { professionalId } of quotes) {
        notes.push(
          await this.conversations.postEvent(tx, {
            clientId: client.id,
            professionalId,
            authorId: client.id,
            event: 'QUOTE_REJECTED',
            text,
            orderId,
          }),
        );
      }
      return { notes, refused: quotes.map((q) => q.professionalId), released: await this.ranking.releaseToOthers(orderId, tx) };
    });
    this.notifications.sendSoon();
    this.conversations.emitMessages(result.notes);
    this.realtime.emitToUsers(result.refused, 'quote.updated', { orderId });
    this.ranking.announce(orderId, result.released);
    return { dismissed: result.refused.length };
  }

  async withdraw(pro: AuthUser, quoteId: string) {
    const quote = await this.findQuote(quoteId);
    if (quote.professionalId !== pro.id) throw new ForbiddenException('Not your quote');
    const updated = await this.closeQuote(quoteId, quote, 'WITHDRAWN', pro.id);
    this.realtime.emitToUsers([quote.order.clientId], 'quote.updated', { quoteId });
    return updated;
  }

  /**
   * Rejects or withdraws a quote under the same order lock that accept uses, and only while it is
   * still active: a quote accepted at the same moment can no longer be turned into REJECTED.
   */
  private async closeQuote(
    quoteId: string,
    quote: { orderId: string; professionalId: string; order: { clientId: string } },
    status: 'REJECTED' | 'WITHDRAWN',
    byId: string,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockOrder(quote.orderId, tx);
      const changed = await tx.quote.updateMany({ where: { id: quoteId, status: { in: [...ACTIVE_QUOTE] } }, data: { status } });
      if (changed.count === 0) throw new BadRequestException('Este orçamento não está mais ativo.');
      await reopenIfNoQuotes(tx, quote.orderId);
      const name = await this.conversations.firstName(tx, byId);
      const note = await this.conversations.postEvent(tx, {
        clientId: quote.order.clientId,
        professionalId: quote.professionalId,
        authorId: byId,
        event: status === 'REJECTED' ? 'QUOTE_REJECTED' : 'QUOTE_WITHDRAWN',
        text: status === 'REJECTED' ? `${name} recusou o orçamento.` : `${name} retirou o orçamento.`,
        orderId: quote.orderId,
      });
      return { quote: await tx.quote.findUniqueOrThrow({ where: { id: quoteId } }), note };
    });
    this.conversations.emitMessage(result.note.users, result.note.message);
    return result.quote;
  }

  private async lockOrder(orderId: string, tx: Tx) {
    await RowLocks.order(tx, orderId);
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private async findQuote(quoteId: string, tx: Tx = this.prisma) {
    const quote = await tx.quote.findUnique({ where: { id: quoteId }, include: { starts: true, order: { select: { clientId: true } } } });
    if (!quote) throw new NotFoundException('Quote not found');
    return quote;
  }
}
