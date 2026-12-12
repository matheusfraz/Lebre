import { Injectable, Logger } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { ExpoPushService } from '../../integrations/expo-push/expo-push.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export type NotificationType =
  | 'order.available'
  | 'order.direct'
  | 'order.direct_expiring'
  | 'order.direct_declined'
  | 'order.no_quotes'
  | 'quote.created'
  | 'quote.accepted'
  | 'quote.rejected'
  | 'message.created'
  | 'booking.reminder'
  | 'booking.completed'
  | 'booking.cancelled'
  | 'review.available'
  | 'subscription.trial_ending'
  | 'subscription.first_charge_soon'
  | 'subscription.payment_failed'
  | 'professional.suspended'
  | 'demand.professional_available';

export interface NotificationInput {
  title: string;
  body: string;
  type: NotificationType;
  data?: Record<string, unknown>;
}

const MAX_ATTEMPTS = 5;

/**
 * Push notifications go through a queue table: services enqueue inside their own
 * transaction, and a scheduled job sends pending rows through Expo Push.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: ExpoPushService,
  ) {}

  async enqueue(userIds: string[], input: NotificationInput, tx: Tx = this.prisma): Promise<void> {
    if (userIds.length === 0) return;
    await tx.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        title: input.title,
        body: input.body,
        data: { type: input.type, ...input.data } as Prisma.InputJsonValue,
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
    const overLimit = new Set(
      counts.filter((c) => c._count._all >= BusinessRules.MAX_NEW_ORDER_PUSHES_PER_HOUR).map((c) => c.userId),
    );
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

  /** Called every minute by the scheduler. */
  async processQueue(batchSize = 500): Promise<number> {
    const pending = await this.prisma.notification.findMany({
      where: { status: 'PENDING', attempts: { lt: MAX_ATTEMPTS } },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
      include: { user: { select: { devices: { select: { pushToken: true } } } } },
    });
    if (pending.length === 0) return 0;

    const messages = pending.flatMap((n) =>
      n.user.devices.map((d) => ({
        notificationId: n.id,
        message: { to: d.pushToken, title: n.title, body: n.body, data: (n.data ?? {}) as Record<string, unknown> },
      })),
    );
    const tickets = await this.push.send(messages.map((m) => m.message));

    const failedById = new Map<string, string>();
    const deadTokens: string[] = [];
    tickets.forEach((ticket, i) => {
      if (ticket.status === 'ok') return;
      failedById.set(messages[i].notificationId, ticket.message ?? ticket.details?.error ?? 'unknown');
      if (ticket.details?.error === 'DeviceNotRegistered') deadTokens.push(messages[i].message.to);
    });

    for (const n of pending) {
      const error = failedById.get(n.id);
      const noDevices = n.user.devices.length === 0;
      await this.prisma.notification.update({
        where: { id: n.id },
        data: error
          ? { attempts: { increment: 1 }, lastError: error, status: n.attempts + 1 >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING' }
          : { status: 'SENT', sentAt: new Date(), attempts: { increment: 1 }, lastError: noDevices ? 'no devices' : null },
      });
    }
    if (deadTokens.length > 0) {
      await this.prisma.device.deleteMany({ where: { pushToken: { in: deadTokens } } });
      this.logger.log(`Removed ${deadTokens.length} unregistered push tokens`);
    }
    return pending.length;
  }
}
