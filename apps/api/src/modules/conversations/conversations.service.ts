import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService, type Tx } from '../../database/prisma.service';
import type { MessageEvent, OrderStatus } from '../../generated/prisma/enums.js';
import { withPhotoUrl } from '../../integrations/supabase/photo-url';
import { StoragePaths, isChatPhotoPath } from '../../integrations/supabase/storage-paths';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { isBlockedBetween } from '../safety/blocks';
import { suspendedError } from '../sanctions/account-errors';
import { goodStanding } from '../sanctions/account-standing';
import { SendMessageDto } from './dto/send-message.dto';

/** Same as `ConversationStanding` in packages/shared. */
type ConversationStanding =
  | { kind: 'SERVICE'; scheduledStart: Date; startedAt: Date | null; completedByProAt: Date | null }
  | { kind: 'QUOTE'; amountCents: number }
  | { kind: 'ORDER' }
  | { kind: 'DONE' };

/**
 * One conversation per (client, professional). The client can start it from the professional's profile,
 * and the first quote also creates it. Closing a deal still goes through a quote.
 */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  async listMine(user: AuthUser) {
    const conversations = await this.prisma.conversation.findMany({
      where: { OR: [{ clientId: user.id }, { professionalId: user.id }] },
      include: {
        order: { select: { id: true, category: { select: { name: true } }, status: true } },
        // `deletedAt`: the other side deleted the account. The app shows "Conta excluída" and no composer.
        client: { select: { name: true, photoPath: true, deletedAt: true } },
        professional: { select: { user: { select: { name: true, photoPath: true, deletedAt: true } } } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
        _count: { select: { messages: { where: { readAt: null, authorId: { not: user.id } } } } },
      },
      orderBy: { lastMessageAt: 'desc' },
    });
    const others = conversations.map((c) => (c.clientId === user.id ? c.professionalId : c.clientId));
    const [deals, standings, sellers] = await Promise.all([
      // Both ways: a client who is also a professional can get orders from the professional of the chat.
      this.activeDeals([...conversations, ...others.map((other) => ({ clientId: user.id, professionalId: other }))]),
      this.standings(conversations),
      this.prisma.professionalProfile.findMany({
        where: { userId: { in: others }, verifiedAt: { not: null }, status: { not: 'SUSPENDED' }, user: goodStanding() },
        select: { userId: true },
      }),
    ]);
    const canSell = new Set(sellers.map((p) => p.userId));
    // A block (either way) keeps the history but hides the composer; `blockedByMe` lets the app offer to undo it.
    const [blocks, bannedOthers] = await Promise.all([
      this.prisma.block.findMany({
        where: {
          OR: [
            { blockerId: user.id, blockedId: { in: others } },
            { blockedId: user.id, blockerId: { in: others } },
          ],
        },
        select: { blockerId: true, blockedId: true },
      }),
      // Someone banned reads and answers nothing: same as a block, and the other side is not told why.
      this.prisma.user.findMany({ where: { id: { in: others }, bannedAt: { not: null } }, select: { id: true } }),
    ]);
    const banned = new Set(bannedOthers.map((u) => u.id));
    const byMe = new Set(blocks.filter((b) => b.blockerId === user.id).map((b) => b.blockedId));
    const me = new Set(blocks.filter((b) => b.blockedId === user.id).map((b) => b.blockerId));
    return conversations.map((c, i) => ({
      ...c,
      client: withPhotoUrl(this.storage, c.client),
      professional: { user: withPhotoUrl(this.storage, c.professional.user) },
      activeDeal: deals.get(`${c.clientId}:${c.professionalId}`) ?? null,
      canOrder: c.clientId === user.id || canSell.has(others[i]),
      myDeal: deals.get(`${user.id}:${others[i]}`) ?? null,
      standing: standings.get(`${c.clientId}:${c.professionalId}`) ?? null,
      blocked: byMe.has(others[i]) || me.has(others[i]) || banned.has(others[i]),
      blockedByMe: byMe.has(others[i]),
    }));
  }

  /**
   * The order or service still running between a client and a professional: a direct order waiting for
   * the professional, or a booked service not yet finished. While there is one, the client cannot make
   * another order from the chat. It frees up when it is cancelled, expires, or the service is completed.
   */
  async activeDeal(clientId: string, professionalId: string, tx: Tx = this.prisma) {
    const deals = await this.activeDeals([{ clientId, professionalId }], tx);
    return deals.get(`${clientId}:${professionalId}`) ?? null;
  }

  private async activeDeals(pairs: { clientId: string; professionalId: string }[], tx: Tx = this.prisma) {
    const deals = new Map<string, { orderId: string; bookingId: string | null }>();
    if (!pairs.length) return deals;
    const where = pairs.map((p) => ({ clientId: p.clientId, professionalId: p.professionalId }));
    const [bookings, orders] = await Promise.all([
      tx.booking.findMany({
        where: { OR: where, status: 'SCHEDULED' },
        select: { id: true, orderId: true, clientId: true, professionalId: true },
      }),
      tx.order.findMany({
        where: {
          type: 'DIRECT',
          status: { in: ['OPEN', 'NEGOTIATING'] },
          OR: pairs.map((p) => ({ clientId: p.clientId, targetProfessionalId: p.professionalId })),
        },
        select: { id: true, clientId: true, targetProfessionalId: true },
      }),
    ]);
    for (const o of orders) deals.set(`${o.clientId}:${o.targetProfessionalId}`, { orderId: o.id, bookingId: null });
    for (const b of bookings) deals.set(`${b.clientId}:${b.professionalId}`, { orderId: b.orderId, bookingId: b.id });
    return deals;
  }

  /** Where each pair stands, by what matters most: a service to finish, a quote to answer, an order to quote, or a finished service. */
  private async standings(pairs: { clientId: string; professionalId: string }[]) {
    const standings = new Map<string, ConversationStanding>();
    if (!pairs.length) return standings;
    const where = pairs.map((p) => ({ clientId: p.clientId, professionalId: p.professionalId }));
    const waiting = { in: ['OPEN', 'NEGOTIATING'] as OrderStatus[] };
    const [services, quotes, orders, done] = await Promise.all([
      this.prisma.booking.findMany({
        where: { OR: where, status: 'SCHEDULED' },
        select: { clientId: true, professionalId: true, scheduledStart: true, startedAt: true, completedByProAt: true },
        orderBy: { scheduledStart: 'desc' },
      }),
      this.prisma.quote.findMany({
        where: {
          status: 'SENT',
          order: { status: waiting },
          OR: pairs.map((p) => ({ professionalId: p.professionalId, order: { clientId: p.clientId } })),
        },
        select: { professionalId: true, amountCents: true, order: { select: { clientId: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.order.findMany({
        where: {
          type: 'DIRECT',
          status: waiting,
          OR: pairs.map((p) => ({ clientId: p.clientId, targetProfessionalId: p.professionalId })),
        },
        select: { clientId: true, targetProfessionalId: true },
      }),
      this.prisma.booking.groupBy({ by: ['clientId', 'professionalId'], where: { OR: where, status: 'COMPLETED' } }),
    ]);
    // From what matters least to what matters most: the last one written stays. Of the services, the soonest.
    for (const b of done) standings.set(`${b.clientId}:${b.professionalId}`, { kind: 'DONE' });
    for (const o of orders) standings.set(`${o.clientId}:${o.targetProfessionalId}`, { kind: 'ORDER' });
    for (const q of quotes) standings.set(`${q.order.clientId}:${q.professionalId}`, { kind: 'QUOTE', amountCents: q.amountCents });
    for (const b of services)
      standings.set(`${b.clientId}:${b.professionalId}`, {
        kind: 'SERVICE',
        scheduledStart: b.scheduledStart,
        startedAt: b.startedAt,
        completedByProAt: b.completedByProAt,
      });
    return standings;
  }

  /** Client opens (or reopens) the chat with a professional, with or without an order. */
  async start(client: AuthUser, professionalId: string) {
    if (client.id === professionalId) throw new BadRequestException('Você não pode mandar mensagem para si mesmo.');
    const pro = await this.prisma.professionalProfile.count({
      where: { userId: professionalId, user: { deletedAt: null, bannedAt: null } },
    });
    if (!pro) throw new NotFoundException('Professional not found');
    if (await isBlockedBetween(this.prisma, client.id, professionalId))
      throw new ForbiddenException('Não é possível mandar mensagens para esta pessoa.');
    return this.prisma.conversation.upsert({
      where: { clientId_professionalId: { clientId: client.id, professionalId } },
      create: { clientId: client.id, professionalId },
      update: {},
    });
  }

  /** Pages go back from the newest; each page comes oldest first. Opening it marks the other side's messages as read. */
  async listMessages(user: AuthUser, id: string, query: PaginationQueryDto) {
    await this.findParticipant(user, id);
    const messages = await this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'desc' },
      skip: query.skip,
      take: query.pageSize,
    });
    await this.prisma.message.updateMany({
      where: { conversationId: id, authorId: { not: user.id }, readAt: null },
      data: { readAt: new Date() },
    });
    return Promise.all(
      messages.reverse().map(async (m) => ({ ...m, photoUrl: m.photoPath ? await this.storage.createDownloadUrl(m.photoPath) : null })),
    );
  }

  async createPhotoUploadUrl(user: AuthUser, id: string) {
    const conversation = await this.findParticipant(user, id);
    await this.assertNotBlocked(user, conversation);
    await this.assertMayWrite(user, conversation);
    return this.storage.createUploadUrl('private', StoragePaths.chatPhoto(id));
  }

  async send(user: AuthUser, id: string, dto: SendMessageDto) {
    const conversation = await this.findParticipant(user, id);
    if (dto.photoPath && !isChatPhotoPath(dto.photoPath, id)) throw new BadRequestException('Invalid photo path');
    const other = conversation.clientId === user.id ? conversation.professionalId : conversation.clientId;
    // The history stays readable, but nobody receives messages after deleting the account.
    if (await this.prisma.user.count({ where: { id: other, deletedAt: { not: null } } })) {
      throw new ConflictException('Esta conta foi excluída.');
    }
    // Blocked either way: the chat stays readable, nothing new goes through.
    await this.assertNotBlocked(user, conversation);
    await this.assertMayWrite(user, conversation);

    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({ data: { conversationId: id, authorId: user.id, text: dto.text, photoPath: dto.photoPath } }),
      this.prisma.conversation.update({ where: { id }, data: { lastMessageAt: new Date() } }),
    ]);
    // Like any messenger: the title is who wrote, by the same name the chat shows.
    const author = await this.prisma.user.findUnique({ where: { id: user.id }, select: { name: true } });
    await this.notifications.enqueue([other], {
      type: 'message.created',
      title: author?.name || 'Nova mensagem',
      body: dto.text ? dto.text.slice(0, 120) : 'Foto',
      data: { conversationId: id },
    });
    this.notifications.sendSoon();
    this.realtime.emitToUsers([other, user.id], 'message.created', message);
    return message;
  }

  /**
   * Posts the order as a card in the client's chat with the professional (created if needed).
   * Called inside the order transaction; returns what to emit once it commits.
   */
  async postOrderMessage(
    tx: Tx,
    order: { id: string; clientId: string; professionalId: string; categoryName: string },
  ): Promise<{ users: string[]; message: unknown }> {
    const conversation = await tx.conversation.upsert({
      where: { clientId_professionalId: { clientId: order.clientId, professionalId: order.professionalId } },
      create: { clientId: order.clientId, professionalId: order.professionalId, orderId: order.id },
      update: { orderId: order.id, lastMessageAt: new Date() },
    });
    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        authorId: order.clientId,
        orderId: order.id,
        text: `Pedido de ${order.categoryName.toLowerCase()}`,
      },
    });
    return { users: [order.clientId, order.professionalId], message };
  }

  /** Posts the accepted quote as a service card in the chat (its status follows the booking). */
  async postBookingMessage(
    tx: Tx,
    booking: { id: string; orderId: string; clientId: string; professionalId: string; amountCents: number },
  ): Promise<{ users: string[]; message: unknown }> {
    const conversation = await tx.conversation.upsert({
      where: { clientId_professionalId: { clientId: booking.clientId, professionalId: booking.professionalId } },
      create: { clientId: booking.clientId, professionalId: booking.professionalId, orderId: booking.orderId },
      update: { orderId: booking.orderId, lastMessageAt: new Date() },
    });
    const amount = (booking.amountCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        authorId: booking.clientId,
        orderId: booking.orderId,
        bookingId: booking.id,
        text: `Orçamento de ${amount} aceito`,
      },
    });
    return { users: [booking.clientId, booking.professionalId], message };
  }

  /**
   * Keeps a step of an order in the chat between the client and the professional, as a system note:
   * a quote sent, rejected or withdrawn, an order that expired or was cancelled, a cancelled service.
   * The author is who did it. Called inside the transaction; returns what to emit once it commits.
   */
  async postEvent(
    tx: Tx,
    note: {
      clientId: string;
      professionalId: string;
      authorId: string;
      event: MessageEvent;
      text: string;
      orderId?: string;
      bookingId?: string;
    },
  ): Promise<{ users: string[]; message: unknown }> {
    const conversation = await tx.conversation.upsert({
      where: { clientId_professionalId: { clientId: note.clientId, professionalId: note.professionalId } },
      create: { clientId: note.clientId, professionalId: note.professionalId, orderId: note.orderId },
      update: { lastMessageAt: new Date() },
    });
    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        authorId: note.authorId,
        event: note.event,
        text: note.text,
        orderId: note.orderId,
        bookingId: note.bookingId,
      },
    });
    return { users: [note.clientId, note.professionalId], message };
  }

  /** First name of a user, for the system notes ("Pedido cancelado por Ana"). */
  async firstName(tx: Tx, userId: string): Promise<string> {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { name: true } });
    return user?.name?.trim().split(/\s+/)[0] || 'Usuário';
  }

  emitMessages(notes: { users: string[]; message: unknown }[]): void {
    for (const n of notes) this.emitMessage(n.users, n.message);
  }

  emitMessage(users: string[], message: unknown): void {
    this.realtime.emitToUsers(users, 'message.created', message);
  }

  private async assertNotBlocked(user: AuthUser, conversation: { clientId: string; professionalId: string }): Promise<void> {
    const other = conversation.clientId === user.id ? conversation.professionalId : conversation.clientId;
    const banned = await this.prisma.user.count({ where: { id: other, bannedAt: { not: null } } });
    if (banned || (await isBlockedBetween(this.prisma, user.id, other)))
      throw new ForbiddenException('Não é possível mandar mensagens para esta pessoa.');
  }

  /** While suspended a person only writes to whoever they still have a booked service with, to be able to finish it. */
  private async assertMayWrite(user: AuthUser, { clientId, professionalId }: { clientId: string; professionalId: string }): Promise<void> {
    if (!user.suspendedUntil) return;
    const booked = await this.prisma.booking.count({
      where: {
        status: 'SCHEDULED',
        OR: [
          { clientId, professionalId },
          { clientId: professionalId, professionalId: clientId },
        ],
      },
    });
    if (!booked) throw suspendedError(user.suspendedUntil, 'Até lá você só conversa com quem tem serviço marcado com você.');
  }

  private async findParticipant(user: AuthUser, id: string) {
    const conversation = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conversation) throw new NotFoundException('Conversation not found');
    if (conversation.clientId !== user.id && conversation.professionalId !== user.id) {
      throw new ForbiddenException('Not your conversation');
    }
    return conversation;
  }
}
