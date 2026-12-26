import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { ExpoPushService } from '../../integrations/expo-push/expo-push.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export type NotificationType =
  | 'order.available'
  | 'order.direct'
  | 'order.direct_expiring'
  | 'order.direct_declined'
  | 'order.no_quotes'
  | 'order.deadline_passed'
  | 'quote.created'
  | 'quote.accepted'
  | 'quote.rejected'
  | 'quote.start_passed'
  | 'message.created'
  | 'booking.reminder'
  | 'booking.completed'
  | 'booking.not_done'
  | 'booking.no_show'
  | 'booking.no_show_decided'
  | 'booking.cancelled'
  | 'review.available'
  | 'subscription.trial_ending'
  | 'subscription.first_charge_soon'
  | 'subscription.access_ending'
  | 'subscription.payment_failed'
  | 'subscription.payment_received'
  | 'subscription.pix_ready'
  | 'subscription.pix_due'
  | 'professional.suspended'
  | 'verification.approved'
  | 'verification.rejected'
  | 'demand.professional_available';

export interface NotificationInput {
  title: string;
  body: string;
  type: NotificationType;
  data?: Record<string, unknown>;
}

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 500;
/** Android channel, created by the app with sound and high importance (apps/mobile/src/lib/push.ts). */
const ANDROID_CHANNEL = 'default';
/** Advisory lock key, so two API instances never send the same row. The scheduler uses 7_100_001 to 7_100_004. */
const SEND_LOCK = 7_100_005;

/**
 * Push notifications go through a queue table: services enqueue inside their own transaction and call
 * `sendSoon()` after it commits, so the phone rings right away. The minute job sends whatever is left
 * (queued by scheduled steps, or that failed and has to be tried again).
 */
@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  /** Sends run one after another in this instance. */
  private sending: Promise<unknown> = Promise.resolve();
  private sendWaiting = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: ExpoPushService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.sending;
  }

  async enqueue(userIds: string[], input: NotificationInput, tx: Tx = this.prisma): Promise<void> {
    if (userIds.length === 0) return;
    await tx.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        title: input.title,
        body: input.body,
        data: { type: input.type, ...input.data },
      })),
    });
  }

  /** New-order pushes respect the professional's preference and an hourly limit. */
  async enqueueNewOrder(professionalIds: string[], input: NotificationInput, tx: Tx = this.prisma): Promise<void> {
    if (professionalIds.length === 0) return;
    const since = new Date(Date.now() - 3600_000);
    const optedIn = await tx.professionalProfile.findMany({
      where: { userId: { in: professionalIds }, notifyNewOrders: true },
      select: { userId: true },
    });
    const counts = await tx.notification.groupBy({
      by: ['userId'],
      where: {
        userId: { in: optedIn.map((p) => p.userId) },
        createdAt: { gte: since },
        data: { path: ['type'], equals: 'order.available' },
      },
      _count: { _all: true },
    });
    const overLimit = new Set(counts.filter((c) => c._count._all >= BusinessRules.MAX_NEW_ORDER_PUSHES_PER_HOUR).map((c) => c.userId));
    await this.enqueue(
      optedIn.map((p) => p.userId).filter((id) => !overLimit.has(id)),
      input,
      tx,
    );
  }

  listMine(userId: string, query: PaginationQueryDto) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: query.skip,
      take: query.pageSize,
      select: { id: true, title: true, body: true, data: true, createdAt: true },
    });
  }

  async updatePreferences(userId: string, notifyNewOrders: boolean): Promise<{ notifyNewOrders: boolean }> {
    await this.prisma.professionalProfile.update({ where: { userId }, data: { notifyNewOrders } });
    return { notifyNewOrders };
  }

  /**
   * Sends what was just queued, without waiting for the minute job. Call it after the transaction commits;
   * the request does not wait for it. Only first attempts: failed rows are retried by the minute job, so a
   * busy moment does not use up their attempts.
   */
  sendSoon(): void {
    // One send already waiting will pick these rows up too.
    if (this.sendWaiting) return;
    this.sendWaiting = true;
    this.oneAtATime(() => {
      this.sendWaiting = false;
      return this.sendPending({ attempts: 0 });
    }).catch((error: unknown) => this.logger.error(`Sending notifications failed: ${String(error)}`));
  }

  /** Called every minute by the scheduler. */
  processQueue(): Promise<number> {
    return this.oneAtATime(() => this.sendPending({ attempts: { lt: MAX_ATTEMPTS } }));
  }

  private oneAtATime<T>(send: () => Promise<T>): Promise<T> {
    const run = this.sending.then(send);
    this.sending = run.catch(() => undefined);
    return run;
  }

  /** With the lock taken by another instance nothing is sent now; the next minute job gets it. */
  private async sendPending(filter: Pick<Prisma.NotificationWhereInput, 'attempts'>): Promise<number> {
    return (await this.prisma.withAdvisoryLock(SEND_LOCK, () => this.sendBatch(filter))) ?? 0;
  }

  private async sendBatch(filter: Pick<Prisma.NotificationWhereInput, 'attempts'>): Promise<number> {
    const pending = await this.prisma.notification.findMany({
      where: { status: 'PENDING', ...filter },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
      include: { user: { select: { devices: { select: { pushToken: true } } } } },
    });
    if (pending.length === 0) return 0;

    const messages = pending.flatMap((n) =>
      n.user.devices.map((d) => ({
        notificationId: n.id,
        message: {
          to: d.pushToken,
          title: n.title,
          body: n.body,
          data: (n.data ?? {}) as Record<string, unknown>,
          sound: 'default' as const,
          priority: 'high' as const,
          channelId: ANDROID_CHANNEL,
        },
      })),
    );
    const tickets = await this.push.send(messages.map((m) => m.message));

    const delivered = new Set<string>();
    const errors = new Map<string, string>();
    const deadTokens: string[] = [];
    tickets.forEach((ticket, i) => {
      const { notificationId, message } = messages[i];
      if (ticket.status === 'ok') {
        delivered.add(notificationId);
        return;
      }
      errors.set(notificationId, ticket.message ?? ticket.details?.error ?? 'unknown');
      if (ticket.details?.error === 'DeviceNotRegistered') deadTokens.push(message.to);
    });

    // Reaching one of the person's phones is enough: trying again would ring that one twice.
    const failed = pending.filter((n) => errors.has(n.id) && !delivered.has(n.id));
    const failedIds = new Set(failed.map((n) => n.id));
    const done = pending.filter((n) => !failedIds.has(n.id));
    const withoutDevices = done.filter((n) => n.user.devices.length === 0);
    const markSent = (rows: { id: string }[], lastError: string | null) =>
      this.prisma.notification.updateMany({
        where: { id: { in: rows.map((n) => n.id) } },
        data: { status: 'SENT', sentAt: new Date(), attempts: { increment: 1 }, lastError },
      });
    await markSent(
      done.filter((n) => n.user.devices.length > 0),
      null,
    );
    await markSent(withoutDevices, 'no devices');
    for (const n of failed) {
      await this.prisma.notification.update({
        where: { id: n.id },
        data: {
          attempts: { increment: 1 },
          lastError: errors.get(n.id),
          status: n.attempts + 1 >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING',
        },
      });
    }
    if (errors.size > 0) this.logger.warn(`Push refused for ${errors.size} notifications: ${[...new Set(errors.values())].join('; ')}`);
    if (deadTokens.length > 0) {
      await this.prisma.device.deleteMany({ where: { pushToken: { in: deadTokens } } });
      this.logger.log(`Removed ${deadTokens.length} unregistered push tokens`);
    }
    return pending.length;
  }
}
