import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import { AdminService } from '../admin/admin.service';
import { BookingsService } from '../bookings/bookings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrdersService } from '../orders/orders.service';
import { RankingService } from '../ranking/ranking.service';
import { AsaasWebhookService } from '../subscriptions/asaas-webhook.service';
import { PixService } from '../subscriptions/pix.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

/** Advisory lock keys: one per cycle, so a second API instance skips a cycle already running. */
const LOCKS = { minute: 7_100_001, quarter: 7_100_002, hourly: 7_100_003, daily: 7_100_004 } as const;

/**
 * Every deadline is stored as a date on its own row; these cycles process what is due.
 * Every step is idempotent, so running twice gives the same result.
 * Rules triggered by an action (Busy, no-shows) run in the action's own transaction instead.
 */
@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly bookings: BookingsService,
    private readonly ranking: RankingService,
    private readonly subscriptions: SubscriptionsService,
    private readonly pix: PixService,
    private readonly asaasWebhook: AsaasWebhookService,
    private readonly notifications: NotificationsService,
    private readonly admin: AdminService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  everyMinute() {
    return this.run('minute', async () => {
      await this.orders.processDirectDeadlines();
      await this.orders.processSecondWave();
      await this.orders.processNoQuoteStages();
      await this.notifications.processQueue();
      await this.asaasWebhook.processPending();
    });
  }

  @Cron('*/15 * * * *')
  everyQuarterHour() {
    return this.run('quarter', () => this.ranking.refreshMetrics());
  }

  @Cron(CronExpression.EVERY_HOUR)
  hourly() {
    return this.run('hourly', () => this.bookings.processReminders());
  }

  @Cron('0 9 * * *', { timeZone: 'America/Sao_Paulo' })
  daily() {
    return this.run('daily', async () => {
      await this.bookings.processAutoConfirm();
      await this.pix.processLate();
      await this.pix.processReminders();
      await this.subscriptions.processTrialWarnings();
      await this.subscriptions.processAccessEndWarnings();
      await this.admin.purgeReviewedVerificationFiles();
    });
  }

  private async run(name: keyof typeof LOCKS, fn: () => Promise<void>): Promise<void> {
    try {
      await this.prisma.withAdvisoryLock(LOCKS[name], fn);
    } catch (error) {
      this.logger.error(`Scheduled cycle "${name}" failed`, error instanceof Error ? error.stack : String(error));
    }
  }
}
