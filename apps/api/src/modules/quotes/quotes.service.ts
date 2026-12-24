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
import { CapacityService } from '../professionals/capacity.service';
import { assertTakesNewWork, isDirectTo } from '../professionals/takes-work';
import { isBlockedBetween, notBlockedBy } from '../safety/blocks';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { isStaleQuote } from './stale-quote';
import { isUniqueViolation } from '../../database/prisma-errors';

const ACTIVE_QUOTE = ['SENT', 'PAUSED'] as const;

const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: cents % 100 ? 2 : 0 });

@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capacity: CapacityService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly conversations: ConversationsService,
    private readonly storage: SupabaseStorageService,
  ) {}

  /** Max 5 active quotes per order, checked with a row lock so two professionals can't take the 5th slot. */
  async create(pro: AuthUser, orderId: string, dto: CreateQuoteDto) {
    const quote = await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOrder(orderId, tx);
      if (!['OPEN', 'NEGOTIATING'].includes(order.status)) throw new BadRequestException('This order is no longer open');
      if (order.clientId === pro.id) throw new BadRequestException('You cannot quote your own order');

      const visible = await tx.orderVisibility.findUnique({
        where: { orderId_professionalId: { orderId, professionalId: pro.id } },
      });
      if (!visible || (await isBlockedBetween(tx, pro.id, order.clientId)))
        throw new ForbiddenException('This order is not available to you');
      // Who refused a direct order does not quote it after the client opens it to everyone.
      if (order.declinedAt && order.targetProfessionalId === pro.id) throw new ForbiddenException('You refused this order');
      if (order.type === 'OPEN' && pro.suspended) throw new ForbiddenException('You are suspended from open orders');

      if (!isDirectTo(order, pro.id)) await assertTakesNewWork(tx, pro.id);
      const profile = await tx.professionalProfile.findUniqueOrThrow({ where: { userId: pro.id } });
      if (profile.status !== 'AVAILABLE') throw new BadRequestException('You are busy and cannot send new quotes');

      // One quote per professional per order (also a unique index), whatever its status. Only a quote from
      // before the order was reopened gives way: the new quote takes its place.
      const mine = await tx.quote.findUnique({ where: { orderId_professionalId: { orderId, professionalId: pro.id } } });
      if (mine && !isStaleQuote(mine, order)) throw new ConflictException('You already sent a quote for this order');

      const active = await tx.quote.count({ where: { orderId, status: { in: [...ACTIVE_QUOTE] } } });
      if (active >= BusinessRules.MAX_QUOTES_PER_ORDER) throw new ConflictException('This order already has 5 quotes');

      const created = mine
        ? await tx.quote.update({
            where: { id: mine.id },
            data: { ...dto, message: dto.message ?? null, status: 'SENT', createdAt: new Date() },
          })
        : await tx.quote.create({ data: { ...dto, orderId, professionalId: pro.id } }).catch((error: unknown) => {
            if (isUniqueViolation(error)) throw new ConflictException('You already sent a quote for this order');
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
      return { ...created, clientId: order.clientId, note };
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
      },
    });
    return quotes.map((q) => ({ ...q, order: { ...q.order, client: withPhotoUrl(this.storage, q.order.client) } }));
  }

  async listForOrder(user: AuthUser, orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { clientId: true } });
    if (!order) throw new NotFoundException('Order not found');
    const isClient = order.clientId === user.id;
    const quotes = await this.prisma.quote.findMany({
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
      },
    });
    return quotes.map((q) => ({ ...q, professional: { ...q.professional, user: withPhotoUrl(this.storage, q.professional.user) } }));
  }

  /**
   * Accepting closes the order, rejects the other quotes and creates the booking. The professional's subscription is
   * not checked: a quote sent while it was active is worth the same after it ends.
   */
  async accept(client: AuthUser, quoteId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const quote = await this.findQuote(quoteId, tx);
      const order = await this.lockOrder(quote.orderId, tx);
      if (order.clientId !== client.id) throw new ForbiddenException('Not your order');
      if (!['OPEN', 'NEGOTIATING'].includes(order.status)) throw new BadRequestException('This order is closed');
      if (quote.status !== 'SENT') throw new BadRequestException('This quote cannot be accepted now');
      if (await isBlockedBetween(tx, client.id, quote.professionalId)) throw new ForbiddenException('You cannot hire this professional');

      await this.capacity.lock(quote.professionalId, tx);
      if (!(await this.capacity.hasFreeSlot(quote.professionalId, tx))) {
        throw new ConflictException('This professional has no free slots right now');
      }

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
          scheduledStart: quote.proposedStartDate,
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
          body: 'Veja o endereço e combine os detalhes',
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
      return { booking, chat, notify: [quote.professionalId, ...others.map((o) => o.professionalId)] };
    });

    this.notifications.sendSoon();
    this.realtime.emitToUsers(result.notify, 'quote.updated', { bookingId: result.booking.id });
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
      if (changed.count === 0) throw new BadRequestException('Quote is not active');
      await this.reopenIfEmpty(quote.orderId, tx);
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

  /** Back to OPEN when the last active quote is gone. */
  private async reopenIfEmpty(orderId: string, tx: Tx): Promise<void> {
    const active = await tx.quote.count({ where: { orderId, status: { in: [...ACTIVE_QUOTE] } } });
    if (active === 0) {
      await tx.order.updateMany({ where: { id: orderId, status: 'NEGOTIATING' }, data: { status: 'OPEN' } });
    }
  }

  private async lockOrder(orderId: string, tx: Tx) {
    await RowLocks.order(tx, orderId);
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private async findQuote(quoteId: string, tx: Tx = this.prisma) {
    const quote = await tx.quote.findUnique({ where: { id: quoteId }, include: { order: { select: { clientId: true } } } });
    if (!quote) throw new NotFoundException('Quote not found');
    return quote;
  }
}
