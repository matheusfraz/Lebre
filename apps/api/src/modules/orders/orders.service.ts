import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { StoragePaths, isOrderPhotoPath } from '../../integrations/supabase/storage-paths';
import { withPhotoUrl } from '../../integrations/supabase/photo-url';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ConversationsService } from '../conversations/conversations.service';
import { cancelledFor } from './cancelled-for';
import { RankingService } from '../ranking/ranking.service';
import { eligibleProfessional, inCity, score } from '../ranking/ranking.sql';
import { takesNewWork } from '../professionals/takes-work';
import { Prisma, type Order } from '../../generated/prisma/client.js';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListOrdersDto } from './dto/list-orders.dto';
import { directDeadlineAt, nextNoQuoteStageAt, startByFor } from './deadlines';
import { keptCountsSql, keptPercent, keptPercentOf } from '../bookings/kept-services';
import { clientRating, clientRatingOf, ratingSql } from '../reviews/ratings';
import { isBlockedBetween, notBlockedSql } from '../safety/blocks';
import { reopenIfNoQuotes } from '../quotes/reopen-order';
import { hasCurrentQuoteSql, isStaleQuote } from '../quotes/stale-quote';
import { quotesWithoutStarts } from '../quotes/starts';

const ACTIVE_ORDER = ['OPEN', 'NEGOTIATING'] as const;
const ACTIVE_QUOTE = ['SENT', 'PAUSED'] as const;
const NO_ACTIVE_QUOTE = { none: { status: { in: [...ACTIVE_QUOTE] } } };

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ranking: RankingService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly storage: SupabaseStorageService,
    private readonly conversations: ConversationsService,
  ) {}

  createPhotoUploadUrl(userId: string) {
    return this.storage.createUploadUrl('private', StoragePaths.orderPhoto(userId));
  }

  async create(client: AuthUser, dto: CreateOrderDto) {
    const address = await this.prisma.address.findFirst({ where: { id: dto.addressId, userId: client.id } });
    if (!address) throw new NotFoundException('Address not found');
    const category = await this.prisma.category.findFirst({ where: { id: dto.categoryId, active: true } });
    if (!category) throw new NotFoundException('Category not found');
    if (dto.photoPaths?.some((p) => !isOrderPhotoPath(p, client.id)) || new Set(dto.photoPaths).size !== (dto.photoPaths?.length ?? 0)) {
      throw new BadRequestException('Invalid photo paths');
    }

    let chat = null as { users: string[]; message: unknown } | null;
    let released: string[] = [];
    const order = await this.prisma.$transaction(async (tx) => {
      if (dto.type === 'DIRECT') {
        await this.assertDirectTarget(dto, client.id, tx);
        // One order or service at a time with the same professional: two taps at once wait for each other here.
        await RowLocks.client(tx, client.id);
        if (await this.conversations.activeDeal(client.id, dto.targetProfessionalId!, tx)) {
          throw new ConflictException('Você já tem um pedido ou serviço ativo com este profissional.');
        }
      }

      const created = await tx.order.create({
        data: {
          clientId: client.id,
          categoryId: dto.categoryId,
          addressId: dto.addressId,
          type: dto.type,
          targetProfessionalId: dto.type === 'DIRECT' ? dto.targetProfessionalId : null,
          description: dto.description,
          startWithinDays: dto.startWithinDays ?? null,
          startBy: startByFor(dto.startWithinDays),
          waveStartedAt: new Date(),
          expiresAt: dto.type === 'DIRECT' ? directDeadlineAt() : null,
          nextStageAt: dto.type === 'OPEN' ? nextNoQuoteStageAt(0) : null,
          photos: dto.photoPaths ? { create: dto.photoPaths.map((path, position) => ({ path, position })) } : undefined,
        },
      });

      if (dto.type === 'DIRECT') {
        await tx.orderVisibility.create({
          data: { orderId: created.id, professionalId: dto.targetProfessionalId!, wave: 0, score: 0 },
        });
        await this.notifications.enqueue(
          [dto.targetProfessionalId!],
          {
            type: 'order.direct',
            title: `Pedido direto de ${category.name.toLowerCase()}`,
            body: 'Você tem 4 h para responder',
            data: { orderId: created.id },
          },
          tx,
        );
        // A direct order also shows up as a card in the chat with that professional.
        chat = await this.conversations.postOrderMessage(tx, {
          id: created.id,
          clientId: client.id,
          professionalId: dto.targetProfessionalId!,
          categoryName: category.name,
        });
      } else {
        released = await this.ranking.releaseFirstWave(created.id, tx);
      }
      return created;
    });

    this.notifications.sendSoon();
    this.ranking.announce(order.id, released);
    if (dto.type === 'DIRECT') this.realtime.emitToUsers([dto.targetProfessionalId!], 'order.available', { orderId: order.id });
    if (chat) this.conversations.emitMessage(chat.users, chat.message);
    return order;
  }

  async listMine(clientId: string, query: ListOrdersDto) {
    const orders = await this.prisma.order.findMany({
      where: { clientId, status: query.status },
      orderBy: { createdAt: 'desc' },
      skip: query.skip,
      take: query.pageSize,
      include: {
        category: { select: { name: true, slug: true } },
        targetProfessional: { select: { userId: true, user: { select: { name: true, photoPath: true, deletedAt: true } } } },
        _count: { select: { quotes: { where: { status: { in: [...ACTIVE_QUOTE] } } } } },
      },
    });
    return orders.map((o) => ({ ...o, targetProfessional: this.targetCard(o.targetProfessional) }));
  }

  /** The professional a direct order was sent to, with their photo. */
  private targetCard(target: { userId: string; user: { name: string | null; photoPath: string | null; deletedAt: Date | null } } | null) {
    return target && { userId: target.userId, user: withPhotoUrl(this.storage, target.user) };
  }

  /** Orders a professional can see right now, the ones sent straight to them first. Only the neighborhood, never the address. */
  async listAvailable(pro: AuthUser, query: ListOrdersDto) {
    // A professional not verified yet or paused (no subscription) sees no open orders, even ones shown to them before:
    // only direct orders that came before and still wait. Those can be refused, but not quoted until they subscribe.
    const directOnly = !(await takesNewWork(this.prisma, pro.id));
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        type: string;
        description: string;
        created_at: Date;
        category: string;
        category_slug: string;
        neighborhood: string;
        quote_count: number;
        kept: number;
        broken: number;
        client_rating_avg: number | null;
        client_rating_count: number;
        expires_at: Date | null;
        start_by: Date | null;
        client_name: string | null;
        client_photo_path: string | null;
      }[]
    >`
      SELECT o.id, o.type, o.description, o.created_at, o.expires_at, o.start_by, c.name AS category, c.slug AS category_slug, a.neighborhood,
             (SELECT COUNT(*)::int FROM quotes q WHERE q.order_id = o.id AND q.status IN ('SENT', 'PAUSED')) AS quote_count,
             ks.kept, ks.broken,
             cr.avg AS client_rating_avg, cr.count AS client_rating_count,
             cu.name AS client_name, cu.photo_path AS client_photo_path
      FROM order_visibility v
      JOIN orders o ON o.id = v.order_id
      JOIN users cu ON cu.id = o.client_id
      JOIN categories c ON c.id = o.category_id
      JOIN addresses a ON a.id = o.address_id
      CROSS JOIN LATERAL (${ratingSql('CLIENT', Prisma.sql`o.client_id`)}) cr
      CROSS JOIN LATERAL (${keptCountsSql('client', Prisma.sql`o.client_id`)}) ks
      WHERE v.professional_id = ${pro.id}::uuid
        AND o.status IN ('OPEN', 'NEGOTIATING')
        AND (o.type = 'DIRECT' OR ${pro.suspended} = false)
        AND (${directOnly} = false OR (o.type = 'DIRECT' AND o.target_professional_id = ${pro.id}::uuid))
        AND NOT ${hasCurrentQuoteSql(Prisma.sql`${pro.id}::uuid`)}
        AND NOT (o.declined_at IS NOT NULL AND o.target_professional_id = ${pro.id}::uuid)
        AND ${notBlockedSql(Prisma.sql`${pro.id}::uuid`, Prisma.sql`o.client_id`)}
      ORDER BY (o.type = 'DIRECT') DESC, v.released_at DESC
      LIMIT ${query.pageSize} OFFSET ${query.skip}
    `;
    return rows.map(({ category_slug, client_rating_avg, client_rating_count, client_name, client_photo_path, kept, broken, ...r }) => ({
      ...r,
      categorySlug: category_slug,
      // Like ride apps: the professional sees who asked (first name and photo) before quoting, never the full name.
      client: this.clientCard(client_name, client_photo_path, null),
      clientRating: clientRating({ avg: client_rating_avg, count: client_rating_count }),
      clientKeptPercent: keptPercent({ kept, broken }),
    }));
  }

  /**
   * How many open orders of the professional's categories were made in their city in the last days. Only the number:
   * the app shows it to who has no subscription, as what they are missing.
   */
  async countNearby(pro: AuthUser): Promise<{ count: number; days: number }> {
    const days = BusinessRules.MISSED_ORDERS_WINDOW_DAYS;
    const [{ count }] = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count
      FROM orders o
      JOIN addresses a ON a.id = o.address_id
      JOIN professional_profiles p ON p.user_id = ${pro.id}::uuid
      WHERE o.type = 'OPEN'
        AND o.status <> 'CANCELLED'
        AND o.created_at > (now() AT TIME ZONE 'UTC') - make_interval(days => ${days})
        AND o.client_id <> p.user_id
        AND ${inCity(Prisma.sql`a.city_id`)}
        AND EXISTS (SELECT 1 FROM professional_categories pc WHERE pc.professional_id = p.user_id AND pc.category_id = o.category_id)
        AND ${notBlockedSql(Prisma.sql`p.user_id`, Prisma.sql`o.client_id`)}
    `;
    return { count, days };
  }

  private clientCard(name: string | null, photoPath: string | null, deletedAt: Date | null) {
    return { firstName: name?.trim().split(/\s+/)[0] ?? null, photoUrl: photoPath ? this.storage.publicUrl(photoPath) : null, deletedAt };
  }

  /** Clients see everything; professionals see the full address only after their quote is accepted. */
  async getById(user: AuthUser, id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        category: true,
        client: { select: { name: true, photoPath: true, deletedAt: true } },
        targetProfessional: { select: { userId: true, user: { select: { name: true, photoPath: true, deletedAt: true } } } },
        address: { select: { text: true, complement: true, neighborhood: true, city: true, latitude: true, longitude: true } },
        photos: { orderBy: { position: 'asc' } },
        quotes: {
          where: { professionalId: user.id },
          select: { id: true, status: true, createdAt: true, booking: { select: { status: true } } },
        },
        visibility: { where: { professionalId: user.id }, select: { wave: true } },
        // A cancelled or no-show booking no longer gives the professional the full address.
        bookings: { where: { professionalId: user.id, status: { in: ['SCHEDULED', 'COMPLETED'] } }, select: { id: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const isClient = order.clientId === user.id;
    const canSee = isClient || order.visibility.length > 0 || order.quotes.length > 0;
    if (!canSee) throw new ForbiddenException('Este pedido não está disponível para você.');

    const photos = await Promise.all(order.photos.map((p) => this.storage.createDownloadUrl(p.path)));
    const fullAddress = isClient || order.bookings.length > 0;
    const { visibility, bookings, quotes, address, client, ...rest } = order;
    // Professionals see how many of their services this client kept, and the stars other professionals gave them.
    const [clientKeptPercent, rating] = isClient
      ? [null, null]
      : await Promise.all([keptPercentOf(this.prisma, 'client', order.clientId), clientRatingOf(this.prisma, order.clientId)]);
    return {
      ...rest,
      targetProfessional: this.targetCard(rest.targetProfessional),
      // Once it is open to everyone, who it was sent to first and how they answered stay between the two of them.
      ...(!isClient && rest.targetProfessionalId !== user.id
        ? { targetProfessional: null, targetProfessionalId: null, declinedAt: null, declineReason: null, deadlineMissedAt: null }
        : {}),
      clientKeptPercent,
      client: isClient ? null : this.clientCard(client.name, client.photoPath, client.deletedAt),
      clientRating: rating,
      photoUrls: photos,
      // A quote from before the order was reopened no longer counts: the professional can quote again.
      myQuote:
        quotes[0] && !isStaleQuote(quotes[0], order) ? { id: quotes[0].id, status: quotes[0].status, booking: quotes[0].booking } : null,
      address: fullAddress ? address : { neighborhood: address.neighborhood, city: address.city },
    };
  }

  async cancel(client: AuthUser, id: string, reason?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      // Locked like quote creation and acceptance, so a quote accepted at the same moment cannot be cancelled under it.
      const order = await this.lockOwn(client.id, id, tx);
      const expiredDirect = order.type === 'DIRECT' && order.status === 'EXPIRED';
      if (!expiredDirect && !ACTIVE_ORDER.includes(order.status as (typeof ACTIVE_ORDER)[number])) {
        throw new BadRequestException('Este pedido não pode mais ser cancelado.');
      }
      const quoted = await tx.quote.findMany({
        where: { orderId: id, status: { in: [...ACTIVE_QUOTE] } },
        select: { professionalId: true },
      });
      await tx.quote.updateMany({ where: { orderId: id, status: { in: [...ACTIVE_QUOTE] } }, data: { status: 'REJECTED' } });
      const cancelReason = reason?.trim() || null;
      const cancelled = await tx.order.update({
        where: { id },
        data: { status: 'CANCELLED', nextStageAt: null, expiresAt: null, cancelReason, cancelledAt: new Date() },
        include: { category: { select: { name: true } } },
      });
      // Kept in the chat with the professional the order was sent to and with each one who had quoted it.
      const professionals = new Set([
        ...(order.targetProfessionalId ? [order.targetProfessionalId] : []),
        ...quoted.map((q) => q.professionalId),
      ]);
      const name = await this.conversations.firstName(tx, client.id);
      const text = `Pedido cancelado por ${name}.${cancelReason ? ` Motivo: ${cancelReason}` : ''}`;
      await this.notifications.enqueue(
        cancelledFor(order, quoted),
        {
          type: 'order.cancelled',
          title: `Pedido de ${cancelled.category.name.toLowerCase()} cancelado`,
          body: `${name} cancelou o pedido.${cancelReason ? ` Motivo: ${cancelReason.slice(0, 120)}` : ''}`,
          data: { orderId: id },
        },
        tx,
      );
      const notes = [];
      for (const professionalId of professionals) {
        notes.push(
          await this.conversations.postEvent(tx, {
            clientId: client.id,
            professionalId,
            authorId: client.id,
            event: 'ORDER_CANCELLED',
            text,
            orderId: id,
          }),
        );
      }
      const { category: _, ...rest } = cancelled;
      return { cancelled: rest, notes };
    });
    this.notifications.sendSoon();
    this.conversations.emitMessages(result.notes);
    return result.cancelled;
  }

  /**
   * The professional a direct order was sent to refuses it, with a reason. The reason stays in the chat,
   * and the client is free at once to open the order to everyone or cancel it (same choice as a missed
   * deadline). Refusing does not touch the stars, and counts as an answer for the response time.
   */
  async decline(pro: AuthUser, id: string, reason: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      await RowLocks.order(tx, id);
      const order = await tx.order.findFirst({ where: { id, type: 'DIRECT', targetProfessionalId: pro.id } });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status !== 'OPEN') throw new BadRequestException('Este pedido não está mais esperando sua resposta.');
      if (await tx.quote.count({ where: { orderId: id, professionalId: pro.id, status: { not: 'EXPIRED' } } })) {
        throw new BadRequestException('Você já enviou um orçamento para este pedido.');
      }
      const declineReason = reason.trim();
      const declined = await tx.order.update({
        where: { id },
        data: { status: 'EXPIRED', expiresAt: null, declinedAt: new Date(), declineReason },
      });
      const name = await this.conversations.firstName(tx, pro.id);
      await this.notifications.enqueue(
        [order.clientId],
        {
          type: 'order.direct_declined',
          title: `${name} não pode atender este pedido`,
          body: 'Abra o pedido para todos os profissionais ou cancele',
          data: { orderId: id },
        },
        tx,
      );
      const note = await this.conversations.postEvent(tx, {
        clientId: order.clientId,
        professionalId: pro.id,
        authorId: pro.id,
        event: 'ORDER_DECLINED',
        text: `${name} recusou o pedido. Motivo: ${declineReason}`,
        orderId: id,
      });
      return { declined, note };
    });
    this.notifications.sendSoon();
    this.conversations.emitMessage(result.note.users, result.note.message);
    return result.declined;
  }

  /**
   * The client starts a stopped order over, as many times as needed: a direct one refused or not answered, one that
   * expired, or one whose service was cancelled or not started. It goes to every professional of the category in the city,
   * and the days to start count again. What weighed on someone's percentage stays.
   */
  async reopen(client: AuthUser, id: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOwn(client.id, id, tx);
      if (order.status !== 'EXPIRED' && order.status !== 'CANCELLED')
        throw new BadRequestException('Este pedido não pode ser reaberto agora.');
      const reopened = await tx.order.update({
        where: { id },
        data: {
          type: 'OPEN',
          status: 'OPEN',
          expiresAt: null,
          cancelReason: null,
          cancelledAt: null,
          startBy: startByFor(order.startWithinDays),
          noQuoteStage: 0,
          currentWave: 1,
          waveStartedAt: new Date(),
          nextStageAt: nextNoQuoteStageAt(0),
        },
      });
      return { reopened, released: await this.ranking.releaseFirstWave(id, tx) };
    });
    this.notifications.sendSoon();
    this.ranking.announce(id, result.released);
    return result.reopened;
  }

  /** "Tell me when a professional is available nearby", stored as a demand alert. Asking again keeps the one still waiting. */
  async createDemandAlert(client: AuthUser, id: string) {
    const order = await this.findOwn(client.id, id);
    const address = await this.prisma.address.findUniqueOrThrow({ where: { id: order.addressId } });
    const waiting = await this.prisma.demandAlert.findFirst({
      where: { clientId: client.id, categoryId: order.categoryId, cityId: address.cityId, notifiedAt: null },
    });
    if (waiting) return waiting;
    return this.prisma.demandAlert.create({
      data: {
        clientId: client.id,
        categoryId: order.categoryId,
        cityId: address.cityId,
        latitude: address.latitude,
        longitude: address.longitude,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Scheduled steps (called by the jobs module, every minute)
  // ---------------------------------------------------------------------------

  /**
   * Runs a scheduled step on each order that is due. The order is locked and checked again first: since the search, a
   * professional may have quoted it or the client cancelled it. One that fails is logged and does not hold the others.
   */
  private async eachDue(due: Prisma.OrderWhereInput, step: (order: Order, tx: Tx) => Promise<void>): Promise<void> {
    const orders = await this.prisma.order.findMany({ where: due, select: { id: true }, orderBy: { createdAt: 'asc' }, take: 200 });
    for (const { id } of orders) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await RowLocks.order(tx, id);
          const order = await tx.order.findFirst({ where: { AND: [due, { id }] } });
          if (order) await step(order, tx);
        });
      } catch (error) {
        this.logger.error(`Scheduled step failed for order ${id}`, error instanceof Error ? error.stack : String(error));
      }
    }
  }

  /**
   * Open orders whose first wave went out 2 h ago with fewer than 5 quotes become visible to every eligible
   * professional. Counted from the current first wave (`waveStartedAt`), so a reopened order gets its 2 h again. One that
   * is full waits: if a quote is withdrawn or refused later, it is released then.
   */
  async processSecondWave(): Promise<number> {
    const waves: { orderId: string; released: string[] }[] = [];
    const before = new Date(Date.now() - BusinessRules.SECOND_WAVE_AFTER_MS);
    // The full ones are left out here, so they never fill the batch.
    const due = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT o.id FROM orders o
      WHERE o.type = 'OPEN' AND o.status IN ('OPEN', 'NEGOTIATING') AND o.current_wave = 1
        AND o.wave_started_at <= (${before}::timestamptz AT TIME ZONE 'UTC')
        AND (SELECT COUNT(*) FROM quotes q WHERE q.order_id = o.id AND q.status IN ('SENT', 'PAUSED')) < ${BusinessRules.MAX_QUOTES_PER_ORDER}
      ORDER BY o.created_at
      LIMIT 200
    `;
    if (due.length === 0) return 0;
    await this.eachDue(
      {
        id: { in: due.map((o) => o.id) },
        type: 'OPEN',
        status: { in: [...ACTIVE_ORDER] },
        currentWave: 1,
        waveStartedAt: { lte: before },
      },
      async ({ id }, tx) => {
        const quotes = await tx.quote.count({ where: { orderId: id, status: { in: [...ACTIVE_QUOTE] } } });
        if (quotes < BusinessRules.MAX_QUOTES_PER_ORDER)
          waves.push({ orderId: id, released: await this.ranking.releaseSecondWave(id, tx) });
      },
    );
    for (const { orderId, released } of waves) this.ranking.announce(orderId, released);
    return waves.reduce((total, { released }) => total + released.length, 0);
  }

  /**
   * Direct orders without an answer in time (4 h) expire. The client then chooses in the app:
   * open to every professional (`reopen`) or cancel.
   */
  async processDirectDeadlines(): Promise<number> {
    // A direct order waiting always has a deadline. Without one, its only quote was rejected before that ended the wait
    // (see `reopenIfNoQuotes` in quotes): the client gets the same choice.
    await this.prisma.order.updateMany({
      where: { type: 'DIRECT', status: 'OPEN', expiresAt: null, quotes: { some: {}, ...NO_ACTIVE_QUOTE } },
      data: { status: 'EXPIRED' },
    });
    const notes: { users: string[]; message: unknown }[] = [];
    let expired = 0;
    await this.eachDue({ type: 'DIRECT', status: 'OPEN', expiresAt: { lte: new Date() }, quotes: NO_ACTIVE_QUOTE }, async (order, tx) => {
      // The moment the deadline ran out, not of this step.
      await tx.order.update({ where: { id: order.id }, data: { status: 'EXPIRED', deadlineMissedAt: order.expiresAt } });
      await this.notifications.enqueue(
        [order.clientId],
        {
          type: 'order.direct_expiring',
          title: 'O profissional não respondeu a tempo',
          body: 'Abra o pedido para todos os profissionais ou cancele',
          data: { orderId: order.id },
        },
        tx,
      );
      expired++;
      if (!order.targetProfessionalId) return;
      const name = await this.conversations.firstName(tx, order.targetProfessionalId);
      notes.push(
        await this.conversations.postEvent(tx, {
          clientId: order.clientId,
          professionalId: order.targetProfessionalId,
          authorId: order.clientId,
          event: 'ORDER_EXPIRED',
          text: `O prazo acabou sem resposta de ${name}.`,
          orderId: order.id,
        }),
      );
    });
    this.conversations.emitMessages(notes);
    return expired;
  }

  /**
   * No-quote escalation. Stage 1: every professional of the category in range is notified.
   * Stage 2: up to 3 suggestions (including related categories) go to the admin queue.
   * Stage 3: the order expires. Only active quotes count: one rejected or withdrawn leaves the order without any.
   */
  async processNoQuoteStages(): Promise<number> {
    // An open order without quotes always has a next stage. One left without it (its only quote was rejected before
    // `reopenIfNoQuotes` set it) would wait forever: it counts again from now.
    for (const noQuoteStage of [0, 1, 2]) {
      await this.prisma.order.updateMany({
        where: { type: 'OPEN', status: 'OPEN', noQuoteStage, nextStageAt: null, quotes: NO_ACTIVE_QUOTE },
        data: { nextStageAt: nextNoQuoteStageAt(noQuoteStage) },
      });
    }
    let done = 0;
    const waves: { orderId: string; released: string[] }[] = [];
    await this.eachDue({ type: 'OPEN', status: 'OPEN', nextStageAt: { lte: new Date() }, quotes: NO_ACTIVE_QUOTE }, async (order, tx) => {
      const stage = order.noQuoteStage + 1;
      await tx.order.update({
        where: { id: order.id },
        data: {
          noQuoteStage: stage,
          nextStageAt: stage < 3 ? nextNoQuoteStageAt(stage) : null,
          status: stage >= 3 ? 'EXPIRED' : undefined,
          currentWave: stage === 1 ? 2 : undefined,
        },
      });

      if (stage === 1) {
        waves.push({ orderId: order.id, released: await this.ranking.releaseSecondWave(order.id, tx) });
        await this.notifications.enqueue(
          [order.clientId],
          {
            type: 'order.no_quotes',
            title: 'Ainda sem orçamentos',
            body: 'Avisamos todos os profissionais perto de você',
            data: { orderId: order.id },
          },
          tx,
        );
      } else if (stage === 2) {
        const suggestions = await this.suggestions(order.id, tx);
        await tx.adminQueueItem.create({ data: { orderId: order.id, suggestedProIds: suggestions } });
      } else {
        await this.notifications.enqueue(
          [order.clientId],
          {
            type: 'order.no_quotes',
            title: 'Seu pedido expirou',
            body: 'Reabra o pedido quando quiser tentar de novo',
            data: { orderId: order.id },
          },
          tx,
        );
      }
      done++;
    });
    for (const { orderId, released } of waves) this.ranking.announce(orderId, released);
    return done;
  }

  /**
   * Orders whose last day went by without a chosen quote expire, with the quotes still waiting (their start is gone
   * too). The client can reopen it, and the days count again from there.
   */
  async processPassedDeadlines(): Promise<number> {
    const updated: { users: string[]; orderId: string }[] = [];
    await this.eachDue({ status: { in: [...ACTIVE_ORDER] }, startBy: { lte: new Date() } }, async (order, tx) => {
      const where = { orderId: order.id, status: { in: [...ACTIVE_QUOTE] } };
      const quotes = await tx.quote.findMany({ where, select: { professionalId: true } });
      await tx.quote.updateMany({ where, data: { status: 'EXPIRED' } });
      await tx.order.update({ where: { id: order.id }, data: { status: 'EXPIRED', nextStageAt: null, expiresAt: null } });
      await this.notifications.enqueue(
        [order.clientId],
        {
          type: 'order.deadline_passed',
          title: 'O prazo do seu pedido acabou',
          body:
            order.type === 'DIRECT'
              ? 'Abra o pedido para todos os profissionais ou cancele'
              : 'Reabra o pedido quando quiser tentar de novo',
          data: { orderId: order.id },
        },
        tx,
      );
      updated.push({ users: [order.clientId, ...quotes.map((q) => q.professionalId)], orderId: order.id });
    });
    for (const { users, orderId } of updated) this.realtime.emitToUsers(users, 'quote.updated', { orderId });
    return updated.length;
  }

  /**
   * Quotes left without a day and hour to pick (they passed, or the professional booked another service for them) stop
   * being active (EXPIRED). The professional is told and can send others. An order left without quotes waits again.
   */
  async processPassedStarts(): Promise<number> {
    let passed = 0;
    const orderIds = [...new Set((await quotesWithoutStarts(this.prisma)).map((q) => q.order_id))];
    if (!orderIds.length) return 0;
    const due = { id: { in: orderIds }, status: { in: [...ACTIVE_ORDER] } };
    const updated: { users: string[]; orderId: string }[] = [];
    await this.eachDue(due, async (order, tx) => {
      // Read again with the order locked: one may have been answered, or have the hour of a cancelled service back.
      const quotes = await quotesWithoutStarts(tx, order.id);
      if (!quotes.length) return;
      await tx.quote.updateMany({ where: { id: { in: quotes.map((q) => q.id) } }, data: { status: 'EXPIRED' } });
      await reopenIfNoQuotes(tx, order.id, { answerAgain: true });
      await this.notifications.enqueue(
        // A paused one has a full schedule and could not send another time now.
        quotes.filter((q) => q.status === 'SENT').map((q) => q.professional_id),
        {
          type: 'quote.start_passed',
          title: 'Seu orçamento ficou sem horários',
          body: 'Eles passaram ou você agendou outro serviço neles. Mande novos horários se puder atender.',
          data: { orderId: order.id },
        },
        tx,
      );
      passed += quotes.length;
      updated.push({ users: [order.clientId, ...quotes.map((q) => q.professional_id)], orderId: order.id });
    });
    for (const { users, orderId } of updated) this.realtime.emitToUsers(users, 'quote.updated', { orderId });
    return passed;
  }

  /** Best-ranked eligible professionals of the order's city for a direct order, including related categories. */
  private async suggestions(orderId: string, tx: Tx): Promise<string[]> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM (
      SELECT DISTINCT ON (p.user_id) p.user_id AS id, ${score} AS score
      FROM orders o
      JOIN addresses a ON a.id = o.address_id
      JOIN professional_categories pc
        ON pc.category_id = o.category_id
        OR pc.category_id IN (SELECT related_category_id FROM related_categories WHERE category_id = o.category_id)
      JOIN professional_profiles p ON p.user_id = pc.professional_id
      JOIN subscriptions s ON s.professional_id = p.user_id
      LEFT JOIN professional_metrics m ON m.professional_id = p.user_id
      WHERE o.id = ${orderId}::uuid AND p.user_id <> o.client_id AND ${eligibleProfessional} AND ${inCity(Prisma.sql`a.city_id`)}
        AND ${notBlockedSql(Prisma.sql`p.user_id`, Prisma.sql`o.client_id`)}
      ORDER BY p.user_id
      ) ranked
      ORDER BY score DESC
    `;
    return rows.slice(0, BusinessRules.NO_QUOTE_SUGGESTIONS).map((r) => r.id);
  }

  private async assertDirectTarget(dto: CreateOrderDto, clientId: string, tx: Tx): Promise<void> {
    if (!dto.targetProfessionalId || dto.targetProfessionalId === clientId) {
      throw new BadRequestException('Escolha um profissional para o pedido direto.');
    }
    const pro = await tx.professionalProfile.findUnique({
      where: { userId: dto.targetProfessionalId },
      select: { status: true, onLeave: true, verifiedAt: true, categories: { select: { categoryId: true } } },
    });
    // Messages go straight to the client's screen, so they are in Portuguese and say why.
    if (!pro) throw new BadRequestException('Esse profissional não foi encontrado.');
    if (!pro.verifiedAt) {
      throw new BadRequestException(
        'Esse profissional ainda não foi verificado (documento e selfie em análise). Ele poderá receber pedidos assim que for aprovado.',
      );
    }
    if (pro.status === 'SUSPENDED' || !(await takesNewWork(tx, dto.targetProfessionalId))) {
      throw new BadRequestException('Esse profissional não está recebendo pedidos no momento.');
    }
    if (pro.status === 'BUSY') {
      throw new BadRequestException(
        'Esse profissional está com a agenda cheia agora. Tente de novo mais tarde ou peça orçamentos a outros.',
      );
    }
    if (pro.onLeave) throw new BadRequestException('Esse profissional está de folga e não está recebendo pedidos agora.');
    if (!pro.categories.some((c) => c.categoryId === dto.categoryId)) {
      throw new BadRequestException('Esse profissional não atende essa categoria. Escolha uma das categorias dele.');
    }
    if (await isBlockedBetween(tx, clientId, dto.targetProfessionalId))
      throw new ForbiddenException('Você não pode fazer pedidos a esse profissional.');
  }

  /** The client's own order, with its row locked until the transaction ends. */
  private async lockOwn(clientId: string, id: string, tx: Tx) {
    await RowLocks.order(tx, id);
    const order = await tx.order.findFirst({ where: { id, clientId } });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private async findOwn(clientId: string, id: string) {
    const order = await this.prisma.order.findFirst({ where: { id, clientId } });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }
}
