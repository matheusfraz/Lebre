import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { Prisma } from '../../generated/prisma/client.js';
import type { PaymentStatus } from '../../generated/prisma/enums.js';
import { fromAsaasDate, toAsaasDate } from '../../integrations/asaas/asaas-dates';
import { AsaasService } from '../../integrations/asaas/asaas.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AsaasWebhookDto } from './dto/asaas-webhook.dto';

const PAYMENT_STATUS: Record<string, PaymentStatus> = {
  PAYMENT_CREATED: 'PENDING',
  PAYMENT_CONFIRMED: 'CONFIRMED',
  PAYMENT_RECEIVED: 'RECEIVED',
  PAYMENT_OVERDUE: 'OVERDUE',
  PAYMENT_REFUNDED: 'REFUNDED',
  PAYMENT_CREDIT_CARD_CAPTURE_REFUSED: 'FAILED',
  PAYMENT_DELETED: 'DELETED',
  PAYMENT_CHARGEBACK_REQUESTED: 'CHARGEBACK',
};

/** How far along a payment is. A status only replaces one with a lower rank; rank 4 is final. */
const PAYMENT_RANK: Record<PaymentStatus, number> = {
  PENDING: 0,
  OVERDUE: 1,
  FAILED: 1,
  CONFIRMED: 2,
  RECEIVED: 3,
  REFUNDED: 4,
  DELETED: 4,
  CHARGEBACK: 4,
};

const UNPAID = ['OVERDUE', 'FAILED', 'CHARGEBACK'] as const;

/** Subscription removed or turned off in Asaas. */
const SUBSCRIPTION_ENDED = new Set(['SUBSCRIPTION_DELETED', 'SUBSCRIPTION_INACTIVATED']);

/**
 * Asaas webhook: keeps subscriptions and payments in sync with what Asaas reports.
 * Separate from SubscriptionsService, which handles what the professional does in the app.
 */
@Injectable()
export class AsaasWebhookService {
  private readonly logger = new Logger(AsaasWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly asaas: AsaasService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Asaas webhook. Each event is stored first under its Asaas id: an event sent again is ignored,
   * and one that fails is retried by the minute job. Asaas always gets 200 once the event is stored,
   * so a bad event never pauses its queue. Processing does not depend on the order events arrive in:
   * a payment status only moves forward, and the subscription status is computed from all its payments.
   */
  async handle(token: string | undefined, body: unknown): Promise<{ received: true }> {
    if (!this.asaas.isValidWebhookToken(token)) throw new UnauthorizedException('Invalid webhook token');
    const envelope = body as Partial<AsaasWebhookDto> | null;
    if (!envelope || typeof envelope.id !== 'string' || typeof envelope.event !== 'string') {
      this.logger.warn('Asaas webhook without event id or name, ignored');
      return { received: true };
    }

    const stored = await this.prisma.webhookEvent.createMany({
      data: [{ id: envelope.id, event: envelope.event, payload: envelope as Prisma.InputJsonValue }],
      skipDuplicates: true,
    });
    if (stored.count === 0) return { received: true }; // Already received: processed or waiting for a retry.

    await this.processEvent(envelope.id);
    return { received: true };
  }

  /** Minute job: retries webhook events that failed (Asaas already got its 200). */
  async processPending(): Promise<number> {
    const pending = await this.prisma.webhookEvent.findMany({
      where: { status: 'PENDING', receivedAt: { lt: new Date(Date.now() - 30_000) } },
      orderBy: { receivedAt: 'asc' },
      select: { id: true },
      take: 50,
    });
    for (const event of pending) await this.processEvent(event.id);
    return pending.length;
  }

  private async processEvent(eventId: string): Promise<void> {
    let notifyOverdue: string | null = null;
    try {
      await this.prisma.$transaction(async (tx) => {
        // Row lock: the request and the retry job never process the same event at the same time.
        await RowLocks.webhookEvent(tx, eventId);
        const event = await tx.webhookEvent.findUniqueOrThrow({ where: { id: eventId } });
        if (event.status !== 'PENDING') return;

        notifyOverdue = await this.applyEvent(event.payload as unknown as AsaasWebhookDto, tx);
        await tx.webhookEvent.update({ where: { id: eventId }, data: { status: 'DONE', processedAt: new Date(), lastError: null } });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const event = await this.prisma.webhookEvent.update({
        where: { id: eventId },
        data: { attempts: { increment: 1 }, lastError: message.slice(0, 500) },
      });
      if (event.attempts >= BusinessRules.WEBHOOK_MAX_ATTEMPTS) {
        await this.prisma.webhookEvent.update({ where: { id: eventId }, data: { status: 'FAILED' } });
      }
      this.logger.error(`Asaas webhook event ${eventId} failed (attempt ${event.attempts}): ${message}`);
      return;
    }

    if (notifyOverdue) {
      await this.notifications.enqueue([notifyOverdue], {
        type: 'subscription.payment_failed',
        title: 'Problema na cobrança',
        body: `Atualize seu cartão em até ${BusinessRules.OVERDUE_GRACE_DAYS} dias para continuar recebendo pedidos`,
      });
    }
  }

  /** Applies one event. Returns the professional to warn when the subscription just became overdue. */
  private async applyEvent(body: AsaasWebhookDto, tx: Tx): Promise<string | null> {
    if (SUBSCRIPTION_ENDED.has(body.event)) {
      const asaasId = body.subscription?.id;
      if (typeof asaasId !== 'string') throw new Error('Subscription event without subscription id');
      // Removed in the Asaas panel (our own cancel already cleared the id, so it matches nothing).
      await tx.subscription.updateMany({
        where: { asaasSubscriptionId: asaasId },
        data: { status: 'CANCELLED', asaasSubscriptionId: null, nextChargeAt: null },
      });
      return null;
    }

    const status = PAYMENT_STATUS[body.event];
    const payment = body.payment;
    if (!status || !payment?.subscription) return null; // Not a subscription payment event we track.
    if (typeof payment.id !== 'string' || typeof payment.value !== 'number' || !Number.isFinite(payment.value)) {
      throw new Error('Malformed payment in webhook');
    }

    const subscription = await tx.subscription.findUnique({ where: { asaasSubscriptionId: payment.subscription } });
    if (!subscription) {
      this.logger.warn(`Webhook for unknown subscription ${payment.subscription}`);
      return null;
    }
    if (subscription.asaasCustomerId && payment.customer && payment.customer !== subscription.asaasCustomerId) {
      this.logger.warn(`Webhook payment ${payment.id} belongs to another customer, ignored`);
      return null;
    }

    // A payment status only moves forward: a late PAYMENT_CREATED or OVERDUE never undoes a confirmation.
    const existing = await tx.payment.findUnique({ where: { asaasPaymentId: payment.id } });
    const paidAt = fromAsaasDate(payment.confirmedDate ?? payment.paymentDate);
    if (!existing) {
      await tx.payment.create({
        data: {
          subscriptionId: subscription.id,
          asaasPaymentId: payment.id,
          amountCents: Math.round(payment.value * 100),
          status,
          dueDate: fromAsaasDate(payment.dueDate),
          paidAt,
        },
      });
    } else if (existing.subscriptionId !== subscription.id) {
      throw new Error(`Payment ${payment.id} already belongs to another subscription`);
    } else if (PAYMENT_RANK[status] > PAYMENT_RANK[existing.status]) {
      await tx.payment.update({ where: { id: existing.id }, data: { status, paidAt: paidAt ?? existing.paidAt } });
    }

    return this.syncSubscriptionStatus(subscription.id, tx);
  }

  /**
   * Subscription status from all its payments, so the result is the same whatever order the events came in:
   * any unpaid charge (overdue, refused card, chargeback) makes it OVERDUE; otherwise a paid one makes it ACTIVE.
   */
  private async syncSubscriptionStatus(subscriptionId: string, tx: Tx): Promise<string | null> {
    const subscription = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
    if (subscription.status === 'CANCELLED') return null;

    // Next charge shown in the app: the earliest pending charge; with none yet, a month after the last paid one.
    const pending = await tx.payment.findFirst({ where: { subscriptionId, status: 'PENDING' }, orderBy: { dueDate: 'asc' } });
    const lastPaid = await tx.payment.findFirst({
      where: { subscriptionId, status: { in: ['CONFIRMED', 'RECEIVED'] } },
      orderBy: { dueDate: 'desc' },
    });
    let nextChargeAt = subscription.nextChargeAt;
    if (pending?.dueDate) nextChargeAt = pending.dueDate;
    else if (lastPaid?.dueDate && (!nextChargeAt || nextChargeAt <= lastPaid.dueDate)) nextChargeAt = monthAfter(lastPaid.dueDate);
    if (nextChargeAt?.getTime() !== subscription.nextChargeAt?.getTime()) {
      await tx.subscription.update({ where: { id: subscriptionId }, data: { nextChargeAt } });
    }

    const unpaid = await tx.payment.findFirst({
      where: { subscriptionId, status: { in: [...UNPAID] } },
      orderBy: { dueDate: 'asc' },
    });
    if (unpaid) {
      if (subscription.status === 'OVERDUE') return null;
      await tx.subscription.update({
        where: { id: subscriptionId },
        data: { status: 'OVERDUE', overdueSince: unpaid.dueDate && unpaid.dueDate < new Date() ? unpaid.dueDate : new Date() },
      });
      return subscription.professionalId;
    }

    if (lastPaid && (subscription.status !== 'ACTIVE' || subscription.overdueSince)) {
      await tx.subscription.update({ where: { id: subscriptionId }, data: { status: 'ACTIVE', overdueSince: null } });
    }
    return null;
  }
}

/** The same day of the next month (the last day when that month is shorter), as an Asaas date at noon in Brasília. */
function monthAfter(date: Date): Date | null {
  const [year, month, day] = toAsaasDate(date).split('-').map(Number);
  const next = new Date(Date.UTC(year, month, 1)); // month is 1-based, so this is the 1st of the next month
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return fromAsaasDate(`${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(Math.min(day, lastDay))}`);
}
