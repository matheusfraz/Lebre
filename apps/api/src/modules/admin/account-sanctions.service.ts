import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { RealtimeService } from '../../realtime/realtime.service';
import { BookingsService } from '../bookings/bookings.service';
import { bookedDay } from '../bookings/start-code';
import { ConversationsService } from '../conversations/conversations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ACCOUNT_STOPPED, OpenWorkService } from '../orders/open-work.service';
import { isSuspended, lastDayLabel } from '../sanctions/account-standing';
import { StorePurchasesService } from '../subscriptions/store-purchases.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { AdminActionsService } from './admin-actions.service';
import type { ListSanctionsDto } from './dto/list-sanctions.dto';
import type { SanctionUserDto } from './dto/sanction-user.dto';
import type { AccountSanction, Prisma } from '../../generated/prisma/client.js';

const DAY_MS = 24 * 3600_000;

const ACTION = { WARNING: 'account.warned', SUSPENSION: 'account.suspended', BAN: 'account.banned' } as const;

/**
 * Warnings, suspensions and bans, given by hand on the admin site (never automatic), always with a reason the person
 * reads. See modules/sanctions/README.md for what each one does in the app.
 */
@Injectable()
export class AccountSanctionsService {
  private readonly logger = new Logger(AccountSanctionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly actions: AdminActionsService,
    private readonly notifications: NotificationsService,
    private readonly conversations: ConversationsService,
    private readonly openWork: OpenWorkService,
    private readonly bookings: BookingsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly stores: StorePurchasesService,
    private readonly realtime: RealtimeService,
  ) {}

  /** The account window of the admin site. */
  async account(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
        isAdmin: true,
        suspendedUntil: true,
        bannedAt: true,
        professional: {
          select: { verifiedAt: true, subscription: { select: { asaasSubscriptionId: true, status: true, nextChargeAt: true } } },
        },
        sanctions: { orderBy: { createdAt: 'desc' }, omit: { userId: true } },
      },
    });
    if (!user) throw new NotFoundException('Conta não encontrada.');
    const [reporters, booked, openOrders, activeQuotes] = await Promise.all([
      this.prisma.report.groupBy({ by: ['authorId'], where: { targetId: id } }),
      // What a ban cancels: one the professional already finished ends as usual.
      this.prisma.booking.count({ where: { status: 'SCHEDULED', completedByProAt: null, OR: [{ clientId: id }, { professionalId: id }] } }),
      this.prisma.order.count({ where: { clientId: id, status: { in: ['OPEN', 'NEGOTIATING'] } } }),
      this.prisma.quote.count({ where: { professionalId: id, status: { in: ['SENT', 'PAUSED'] } } }),
    ]);
    const { professional, ...rest } = user;
    return {
      ...rest,
      suspendedUntil: isSuspended(user) ? user.suspendedUntil : null,
      professional: professional && { verified: !!professional.verifiedAt, paying: paysMonthly(professional.subscription) },
      reportedByPeople: reporters.length,
      openWork: { bookedServices: booked, openOrders, activeQuotes },
    };
  }

  /** The Punições page: at most 200, newest first, with how many people are suspended and banned now. */
  async list({ show = 'current' }: ListSanctionsDto) {
    const now = new Date();
    // Someone banned during a suspension shows only as banned.
    const suspended: Prisma.AccountSanctionWhereInput = {
      kind: 'SUSPENSION',
      liftedAt: null,
      endsAt: { gt: now },
      user: { deletedAt: null, bannedAt: null },
    };
    const banned: Prisma.AccountSanctionWhereInput = { kind: 'BAN', liftedAt: null, user: { deletedAt: null } };
    const filters: Record<NonNullable<ListSanctionsDto['show']>, Prisma.AccountSanctionWhereInput> = {
      suspended,
      banned,
      current: { OR: [suspended, banned] },
      history: { user: { deletedAt: null }, OR: [{ kind: 'WARNING' }, { liftedAt: { not: null } }, { endsAt: { lte: now } }] },
    };
    const [items, suspendedCount, bannedCount] = await Promise.all([
      this.prisma.accountSanction.findMany({
        where: filters[show],
        orderBy: { createdAt: 'desc' },
        take: 200,
        omit: { userId: true },
        include: {
          user: { select: { id: true, name: true, suspendedUntil: true, bannedAt: true, professional: { select: { userId: true } } } },
        },
      }),
      this.prisma.accountSanction.count({ where: suspended }),
      this.prisma.accountSanction.count({ where: banned }),
    ]);
    return {
      items: items.map(({ user, ...sanction }) => ({
        ...sanction,
        user: { ...user, suspendedUntil: isSuspended(user) ? user.suspendedUntil : null, professional: !!user.professional },
      })),
      suspended: suspendedCount,
      banned: bannedCount,
    };
  }

  async apply(admin: AuthUser, userId: string, dto: SanctionUserDto) {
    // Checked before the subscription is touched, and again with the account locked.
    await this.assertCanSanction(this.prisma, userId, dto.kind);
    await this.assertReport(userId, dto.reportId);
    // Stop the charges first: if Asaas fails, nothing changed and the admin can try again.
    if (dto.kind === 'BAN') await this.stopCharges(userId);

    const done = await this.prisma.$transaction(
      async (tx) => {
        await RowLocks.client(tx, userId);
        await this.assertCanSanction(tx, userId, dto.kind);
        // The rest of today plus whole days: "7 dias" given on 01/01 lasts to the end of 08/01, shown as "até 08/01".
        const endsAt = dto.kind === 'SUSPENSION' ? bookedDay(new Date(Date.now() + dto.days! * DAY_MS)).end : null;
        const sanction = await tx.accountSanction.create({
          data: { userId, kind: dto.kind, reason: dto.reason, endsAt, reportId: dto.reportId, adminId: admin.id },
        });
        const note = endsAt ? `${dto.days} dias, até ${lastDayLabel(endsAt)}. ${dto.reason}` : dto.reason;
        await this.actions.record({ admin, action: ACTION[dto.kind], targetType: 'user', targetId: userId, subjectId: userId, note }, tx);
        if (dto.reportId) await this.closeReport(tx, admin, userId, dto.reportId);

        if (dto.kind === 'WARNING') {
          await this.tell(tx, sanction, 'account.warning', 'Aviso do Lebre', dto.reason);
          return { notes: [], cancelled: [] };
        }
        if (endsAt) {
          await tx.user.update({ where: { id: userId }, data: { suspendedUntil: endsAt } });
          const title = `Sua conta está suspensa até ${lastDayLabel(endsAt)}`;
          await this.tell(tx, sanction, 'account.suspended', title, dto.reason);
          return { notes: await this.openWork.close(tx, userId, ACCOUNT_STOPPED), cancelled: [] };
        }
        await tx.user.update({ where: { id: userId }, data: { bannedAt: new Date() } });
        const notes = await this.openWork.close(tx, userId, ACCOUNT_STOPPED);
        const cancelled = await this.bookings.cancelForBan(tx, userId);
        // Their phones ring no more. If the ban is undone, the app registers again when it opens.
        await tx.device.deleteMany({ where: { userId } });
        return { notes, cancelled };
      },
      { timeout: 30_000 },
    );

    this.notifications.sendSoon();
    this.conversations.emitMessages(done.notes);
    this.bookings.afterCancelledForBan(done.cancelled);
    this.realtime.emitToUsers([userId], 'account.updated', {});
    if (dto.kind === 'BAN') this.realtime.disconnectUser(userId);
    return this.account(userId);
  }

  /**
   * Undoes one. A suspension or ban stops counting at once; what it closed (orders, quotes, services, the subscription)
   * does not come back. The line stays in the history as undone.
   */
  async lift(admin: AuthUser, id: string) {
    const found = await this.prisma.accountSanction.findUnique({ where: { id }, include: { user: { select: { deletedAt: true } } } });
    if (!found || found.user.deletedAt) throw new NotFoundException('Punição não encontrada.');
    const { userId } = found;
    await this.prisma.$transaction(async (tx) => {
      await RowLocks.client(tx, userId);
      const sanction = await tx.accountSanction.findUniqueOrThrow({ where: { id } });
      if (sanction.liftedAt) throw new ConflictException('Esta punição já foi desfeita.');
      if (sanction.endsAt && sanction.endsAt <= new Date()) throw new ConflictException('Esta suspensão já terminou.');
      await tx.accountSanction.update({ where: { id }, data: { liftedAt: new Date() } });
      // It leaves the list behind the bell too.
      await tx.notification.deleteMany({ where: { userId, data: { path: ['sanctionId'], equals: id } } });
      if (sanction.kind !== 'WARNING') {
        await tx.user.update({ where: { id: userId }, data: sanction.kind === 'BAN' ? { bannedAt: null } : { suspendedUntil: null } });
        const { suspendedUntil } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { suspendedUntil: true } });
        // A ban over a suspension still under way leaves the suspension: nothing is back to normal yet.
        if (!isSuspended({ suspendedUntil }))
          await this.tell(tx, sanction, 'account.restored', 'Sua conta voltou ao normal', 'Você já pode usar o Lebre como antes');
      }
      await this.actions.record(
        { admin, action: 'account.sanction_lifted', targetType: 'user', targetId: userId, subjectId: userId, note: LIFTED[sanction.kind] },
        tx,
      );
    });
    this.notifications.sendSoon();
    this.realtime.emitToUsers([userId], 'account.updated', {});
    return this.account(userId);
  }

  private async assertCanSanction(tx: Tx, userId: string, kind: SanctionUserDto['kind']): Promise<void> {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { deletedAt: true, isAdmin: true, suspendedUntil: true, bannedAt: true },
    });
    if (!user || user.deletedAt) throw new NotFoundException('Esta conta não existe mais.');
    if (user.isAdmin) throw new BadRequestException('Uma conta de administrador não pode ser punida.');
    if (user.bannedAt) throw new ConflictException('Esta conta já está banida.');
    if (kind === 'SUSPENSION' && isSuspended(user))
      throw new ConflictException(`Esta conta já está suspensa até ${lastDayLabel(user.suspendedUntil!)}. Desfaça essa suspensão antes.`);
  }

  private async assertReport(userId: string, reportId?: string): Promise<void> {
    if (!reportId) return;
    const report = await this.prisma.report.count({ where: { id: reportId, targetId: userId } });
    if (!report) throw new BadRequestException('Esta denúncia não é sobre esta conta.');
  }

  /** Card, Pix or Google Play: nothing more is charged; an App Store subscription only the person can cancel. The free period, which charges nothing, stays as it is. */
  private async stopCharges(userId: string): Promise<void> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { professionalId: userId },
      select: { asaasSubscriptionId: true, asaasCustomerId: true },
    });
    // With a customer in Asaas there may be a subscription whose answer was lost, so it is looked for too.
    const byAsaas = !!subscription?.asaasSubscriptionId || !!subscription?.asaasCustomerId;
    const stop = async () => {
      await this.stores.stopRenewals(userId);
      if (byAsaas) await this.subscriptions.cancel({ id: userId });
    };
    await stop().catch((error: unknown) => {
      this.logger.error(`Subscription of ${userId} not cancelled, so the account was not banned: ${String(error)}`);
      throw new ServiceUnavailableException(
        'Não consegui cancelar a assinatura desta pessoa agora, então nada mudou. Tente de novo em instantes.',
      );
    });
  }

  /** The report it came from is dealt with: closed as reviewed, unless it already was. */
  private async closeReport(tx: Tx, admin: AuthUser, userId: string, reportId: string): Promise<void> {
    const closed = await tx.report.updateMany({
      where: { id: reportId, status: 'OPEN' },
      data: { status: 'REVIEWED', reviewerId: admin.id, reviewedAt: new Date() },
    });
    if (closed.count === 0) return;
    await this.actions.record({ admin, action: 'report.reviewed', targetType: 'report', targetId: reportId, subjectId: userId }, tx);
  }

  private tell(
    tx: Tx,
    { id, userId }: AccountSanction,
    type: 'account.warning' | 'account.suspended' | 'account.restored',
    title: string,
    body: string,
  ): Promise<void> {
    return this.notifications.enqueue([userId], { type, title, body, data: { sanctionId: id } }, tx);
  }
}

const LIFTED = { WARNING: 'Aviso', SUSPENSION: 'Suspensão', BAN: 'Banimento' } as const;

/** Something is charged every month: by Asaas or, renewing by itself, by a store. */
const paysMonthly = (s: { asaasSubscriptionId: string | null; status: string; nextChargeAt: Date | null } | null) =>
  !!s?.asaasSubscriptionId || (s?.status === 'PREPAID' && !!s.nextChargeAt);
