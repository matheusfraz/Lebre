import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import type { PaymentStatus } from '../../generated/prisma/enums.js';
import { AsaasService } from '../../integrations/asaas/asaas.service';
import { ChargesService, type ChargeNews } from './charges.service';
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

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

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
    private readonly charges: ChargesService,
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
      data: [{ id: envelope.id, event: envelope.event, payload: envelope }],
      skipDuplicates: true,
    });
    if (stored.count === 0) return { received: true }; // Already received: processed or waiting for a retry.

    await this.processEvent(envelope.id);
    return { received: true };
  }

  /** Minute job: retries webhook events that failed (Asaas already got its 200). */
  async processPending(): Promise<number> {
    const pending = await this.prisma.webhookEvent.findMany({
      where: { source: 'ASAAS', status: 'PENDING', receivedAt: { lt: new Date(Date.now() - 30_000) } },
      orderBy: { receivedAt: 'asc' },
      select: { id: true },
      take: 50,
    });
    for (const event of pending) await this.processEvent(event.id);
    return pending.length;
  }

  private async processEvent(eventId: string): Promise<void> {
    let news: ChargeNews | null = null;
    try {
      await this.prisma.$transaction(async (tx) => {
        // Row lock: the request and the retry job never process the same event at the same time.
        await RowLocks.webhookEvent(tx, eventId);
        const event = await tx.webhookEvent.findUniqueOrThrow({ where: { id: eventId } });
        if (event.status !== 'PENDING') return;

        news = await this.applyEvent(event.payload as unknown as AsaasWebhookDto, tx);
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

    await this.charges.tell([news]);
  }

  /** Applies one event. Returns what the professional should hear about, if anything. */
  private async applyEvent(body: AsaasWebhookDto, tx: Tx): Promise<ChargeNews | null> {
    if (SUBSCRIPTION_ENDED.has(body.event)) {
      const asaasId = body.subscription?.id;
      if (typeof asaasId !== 'string') throw new Error('Subscription event without subscription id');
      // Removed in the Asaas panel (our own cancel already cleared the id, so it matches nothing).
      await tx.subscription.updateMany({
        where: { asaasSubscriptionId: asaasId },
        data: { status: 'CANCELLED', asaasSubscriptionId: null, billingMethod: null, chargeOnHold: false, nextChargeAt: null },
      });
      return null;
    }

    const status = PAYMENT_STATUS[body.event];
    const payment = body.payment;
    if (!status || !payment?.subscription) return null; // Not a subscription payment event we track.
    if (typeof payment.id !== 'string' || typeof payment.value !== 'number' || !Number.isFinite(payment.value)) {
      throw new Error('Malformed payment in webhook');
    }

    const subscription = await this.subscriptionOf(tx, payment);
    if (!subscription) {
      this.logger.warn(`Webhook for unknown subscription ${payment.subscription}`);
      return null;
    }
    if (subscription.asaasCustomerId && payment.customer && payment.customer !== subscription.asaasCustomerId) {
      this.logger.warn(`Webhook payment ${payment.id} belongs to another customer, ignored`);
      return null;
    }
    return this.charges.apply(tx, subscription.id, { ...payment, subscription: payment.subscription, status });
  }

  /**
   * The professional's subscription a payment belongs to: by its Asaas subscription, or, when that one has just
   * been ended here, by a charge of it already seen or by our id, which Asaas copies to every charge.
   */
  private async subscriptionOf(tx: Tx, payment: NonNullable<AsaasWebhookDto['payment']>) {
    const current = await tx.subscription.findUnique({ where: { asaasSubscriptionId: payment.subscription } });
    if (current) return current;
    const seen = await tx.payment.findFirst({ where: { asaasSubscriptionId: payment.subscription }, include: { subscription: true } });
    if (seen) return seen.subscription;
    if (typeof payment.externalReference !== 'string' || !UUID.test(payment.externalReference)) return null;
    return tx.subscription.findUnique({ where: { id: payment.externalReference } });
  }
}
