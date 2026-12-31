import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import { AdminService } from '../admin/admin.service';
import { BookingsService } from '../bookings/bookings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrdersService } from '../orders/orders.service';
import { RankingService } from '../ranking/ranking.service';
import { AsaasWebhookService } from '../subscriptions/asaas-webhook.service';
import { ChargesService } from '../subscriptions/charges.service';
import { PixService } from '../subscriptions/pix.service';
import { StorePurchasesService } from '../subscriptions/store-purchases.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

/** Advisory lock keys: one per cycle, so a second API instance skips a cycle already running. */
const LOCKS = { minute: 7_100_001, quarter: 7_100_002, hourly: 7_100_003, daily: 7_100_004, reminders: 7_100_006 } as const;

/**
 * Every deadline is stored as a date on its own row; these cycles process what is due.
 * Every step is idempotent, so running twice gives the same result.
 * Rules triggered by an action (Busy) run in the action's own transaction instead.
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
    private readonly charges: ChargesService,
    private readonly asaasWebhook: AsaasWebhookService,
    private readonly stores: StorePurchasesService,
    private readonly notifications: NotificationsService,
    private readonly admin: AdminService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  everyMinute() {
    return this.run('minute', [
      () => this.orders.processPassedDeadlines(),
      () => this.orders.processPassedStarts(),
      () => this.orders.processDirectDeadlines(),
      () => this.orders.processSecondWave(),
      () => this.orders.processNoQuoteStages(),
      () => this.bookings.processNotStarted(),
      () => this.notifications.processQueue(),
      () => this.asaasWebhook.processPending(),
      () => this.stores.processPending(),
      () => this.subscriptions.processLostActivations(),
      () => this.subscriptions.processHeldCharges(),
    ]);
  }

  @Cron('*/15 * * * *')
  everyQuarterHour() {
    return this.run('quarter', [() => this.ranking.refreshMetrics(), () => this.bookings.processDayReminders()]);
  }

  @Cron(CronExpression.EVERY_HOUR)
  hourly() {
    return this.run('hourly', [
      () => this.bookings.processAutoComplete(),
      () => this.bookings.processReminders(),
      () => this.pix.processLate(),
      () => this.charges.processLateCards(),
      () => this.stores.refresh(),
    ]);
  }

  /** The reminders of the day, from 9 h. Looked at again every hour until 20 h, so one is not lost if the API was down at 9 h; nobody gets it twice. */
  @Cron('0 9-20 * * *', { timeZone: 'America/Sao_Paulo' })
  reminders() {
    return this.run('reminders', [
      () => this.pix.processReminders(),
      () => this.subscriptions.processTrialWarnings(),
      () => this.subscriptions.processAccessEndWarnings(),
    ]);
  }

  @Cron('0 9 * * *', { timeZone: 'America/Sao_Paulo' })
  daily() {
    return this.run('daily', [
      () => this.stores.refresh(true),
      () => this.admin.purgeReviewedVerificationFiles(),
      () => this.admin.purgeClosedReportPhotos(),
      () => this.admin.purgeUnsentVerificationFiles(),
    ]);
  }

  /** Runs the steps in order. One that fails is logged and the next ones still run: a stuck order never holds the pushes or the payments. */
  private async run(name: keyof typeof LOCKS, steps: (() => Promise<unknown>)[]): Promise<void> {
    const failed = (error: unknown, what: string) => this.logger.error(what, error instanceof Error ? error.stack : String(error));
    try {
      await this.prisma.withAdvisoryLock(LOCKS[name], async () => {
        for (const [i, step] of steps.entries()) {
          await step().catch((error: unknown) => failed(error, `Scheduled cycle "${name}": step ${i + 1} failed`));
        }
      });
    } catch (error) {
      failed(error, `Scheduled cycle "${name}" failed`);
    }
  }
}
