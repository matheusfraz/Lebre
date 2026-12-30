import { Injectable, Logger } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import type { BillingMethod, PaymentStatus } from '../../generated/prisma/enums.js';
import { fromAsaasDate, startOfBrasiliaDay, toAsaasDate } from '../../integrations/asaas/asaas-dates';
import { AsaasService, type AsaasCharge } from '../../integrations/asaas/asaas.service';
import { NotificationsService } from '../notifications/notifications.service';

/** Status of a charge read from Asaas (the webhook sends event names instead). Others are not tracked. */
const CHARGE_STATUS: Record<string, PaymentStatus> = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  RECEIVED: 'RECEIVED',
  RECEIVED_IN_CASH: 'RECEIVED',
  OVERDUE: 'OVERDUE',
  REFUNDED: 'REFUNDED',
  CHARGEBACK_REQUESTED: 'CHARGEBACK',
};

/**
 * How far along a payment is. A status only replaces one with a lower rank; the last rank is final. Paid beats
 * deleted: money that arrived counts even when the charge was being removed at that moment.
 */
const PAYMENT_RANK: Record<PaymentStatus, number> = {
  PENDING: 0,
  OVERDUE: 1,
  FAILED: 1,
  DELETED: 2,
  CONFIRMED: 3,
  RECEIVED: 4,
  REFUNDED: 5,
  CHARGEBACK: 5,
};

const PAID: PaymentStatus[] = ['CONFIRMED', 'RECEIVED'];
const UNPAID: PaymentStatus[] = ['OVERDUE', 'FAILED', 'CHARGEBACK'];
const PAYABLE: PaymentStatus[] = ['PENDING', 'OVERDUE'];

export interface ChargeReport {
  id: string;
  /** Asaas subscription the charge belongs to. */
  subscription: string;
  value: number;
  status: PaymentStatus;
  dueDate?: string | null;
  paymentDate?: string | null;
  confirmedDate?: string | null;
}

/** Something the professional should hear about, sent after the transaction commits. */
export interface ChargeNews {
  professionalId: string;
  event: 'overdue' | 'paid';
  method: BillingMethod | null;
}

/**
 * Keeps payments and the subscription status in step with the charges in Asaas, whichever way they are heard
 * of: the webhook, or asking Asaas (`refresh`). Applying the same charge again changes nothing.
 */
@Injectable()
export class ChargesService {
  private readonly logger = new Logger(ChargesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly asaas: AsaasService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Asks Asaas for the charges of the current subscription and applies them. Returns what Asaas answered. */
  async refresh(subscription: { id: string; asaasSubscriptionId: string | null }): Promise<AsaasCharge[]> {
    const asaasId = subscription.asaasSubscriptionId;
    if (!asaasId) return [];
    const charges = await this.asaas.listCharges(asaasId);
    const news = await this.prisma.$transaction(async (tx) => {
      const all: (ChargeNews | null)[] = [];
      for (const charge of [...charges].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
        const status = charge.deleted ? 'DELETED' : CHARGE_STATUS[charge.status];
        if (status) all.push(await this.apply(tx, subscription.id, { ...charge, subscription: asaasId, status }));
      }
      return all;
    });
    await this.tell(news);
    return charges.filter((c) => !c.deleted);
  }

  /**
   * Every hour: asks Asaas about every card charge past its day, in case its notice was lost. Without this, someone
   * whose card was charged would be paused after the grace days.
   */
  async processLateCards(): Promise<number> {
    const late = await this.prisma.subscription.findMany({
      where: {
        billingMethod: 'CARD',
        asaasSubscriptionId: { not: null },
        chargeOnHold: false,
        nextChargeAt: { lt: startOfBrasiliaDay(new Date()) },
      },
      select: { id: true, asaasSubscriptionId: true },
    });
    for (const subscription of late) {
      await this.refresh(subscription).catch((error: unknown) =>
        this.logger.error(`Late card charge of subscription ${subscription.id} not checked: ${String(error)}`),
      );
    }
    return late.length;
  }

  /** Applies one charge inside a transaction. The caller passes what it returns to `tell` after the commit. */
  async apply(tx: Tx, subscriptionId: string, charge: ChargeReport): Promise<ChargeNews | null> {
    await RowLocks.subscription(tx, subscriptionId);
    const existing = await tx.payment.findUnique({ where: { asaasPaymentId: charge.id } });
    if (existing && existing.subscriptionId !== subscriptionId) {
      throw new Error(`Payment ${charge.id} already belongs to another subscription`);
    }
    const { status } = charge;
    const paidAt = fromAsaasDate(charge.confirmedDate ?? charge.paymentDate);
    if (!existing) {
      await tx.payment.create({
        data: {
          subscriptionId,
          asaasPaymentId: charge.id,
          asaasSubscriptionId: charge.subscription,
          amountCents: Math.round(charge.value * 100),
          status,
          dueDate: fromAsaasDate(charge.dueDate),
          paidAt,
        },
      });
    } else if (PAYMENT_RANK[status] > PAYMENT_RANK[existing.status]) {
      // A payment status only moves forward: a late "created" or "overdue" never undoes a confirmation.
      await tx.payment.update({ where: { id: existing.id }, data: { status, paidAt: paidAt ?? existing.paidAt } });
    }

    const newlyPaid = PAID.includes(status) && PAYMENT_RANK[existing?.status ?? 'PENDING'] < PAYMENT_RANK.CONFIRMED;
    const subscription = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
    if (subscription.asaasSubscriptionId === charge.subscription) {
      const becameOverdue = await this.sync(subscriptionId, tx);
      const { professionalId, billingMethod: method } = subscription;
      if (becameOverdue) return { professionalId, event: 'overdue', method };
      return newlyPaid ? { professionalId, event: 'paid', method } : null;
    }
    // A charge of a subscription already ended here matters only if money arrived for it.
    if (newlyPaid) await this.creditEnded(tx, subscriptionId, charge.id, paidAt);
    return null;
  }

  /** A charge was moved in Asaas to another day. Its row has the new day from here on, so a late notice of its creation does not bring the old one back. */
  async moved(tx: Tx, subscription: { id: string; asaasSubscriptionId: string }, charge: AsaasCharge, dueDate: string): Promise<void> {
    const due = fromAsaasDate(dueDate);
    await tx.payment.upsert({
      where: { asaasPaymentId: charge.id },
      update: { dueDate: due },
      create: {
        subscriptionId: subscription.id,
        asaasPaymentId: charge.id,
        asaasSubscriptionId: subscription.asaasSubscriptionId,
        amountCents: Math.round(charge.value * 100),
        status: 'PENDING',
        dueDate: due,
      },
    });
  }

  async tell(news: (ChargeNews | null)[]): Promise<void> {
    const days = BusinessRules.OVERDUE_GRACE_DAYS;
    for (const item of news) {
      if (!item) continue;
      const pix = item.method === 'PIX';
      if (item.event === 'overdue') {
        await this.notifications.enqueue([item.professionalId], {
          type: 'subscription.payment_failed',
          title: pix ? 'Seu Pix da assinatura venceu' : 'Problema na cobrança',
          body: pix
            ? `Pague em até ${days} dias depois do vencimento para continuar recebendo pedidos. O código está em Perfil > Assinatura.`
            : `Atualize seu cartão em até ${days} dias para continuar recebendo pedidos`,
        });
      } else if (pix) {
        await this.notifications.enqueue([item.professionalId], {
          type: 'subscription.payment_received',
          title: 'Pix recebido',
          body: 'Sua assinatura do Lebre está em dia. Bom trabalho!',
        });
      }
    }
    if (news.some(Boolean)) this.notifications.sendSoon();
  }

  /**
   * Subscription status from the payments of its current Asaas subscription, so the result is the same whatever
   * order they were heard of: an unpaid charge (overdue, refused card, chargeback) makes it OVERDUE; otherwise a
   * paid one makes it ACTIVE. On the card, a month that failed is left behind once a later one is paid: Asaas does not
   * charge it again and there is no way to pay it in the app, so it would hold back someone who is paying. While awaiting a first Pix, only a payment changes it: no grace days for it.
   * Returns whether it just became overdue.
   */
  private async sync(subscriptionId: string, tx: Tx): Promise<boolean> {
    const subscription = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
    if (subscription.status === 'CANCELLED') return false;
    const pix = subscription.billingMethod === 'PIX';
    const current = { subscriptionId, asaasSubscriptionId: subscription.asaasSubscriptionId };

    // Next charge shown in the app: the earliest pending charge (for a Pix, also the late one, which can still be
    // paid); with none yet, a month after the last paid one.
    const pending = await tx.payment.findFirst({
      where: { ...current, status: { in: pix ? PAYABLE : ['PENDING'] } },
      orderBy: { dueDate: 'asc' },
    });
    const lastPaid = await tx.payment.findFirst({ where: { ...current, status: { in: PAID } }, orderBy: { dueDate: 'desc' } });
    let nextChargeAt = subscription.nextChargeAt;
    if (pending?.dueDate) nextChargeAt = pending.dueDate;
    else if (lastPaid?.dueDate && (!nextChargeAt || nextChargeAt <= lastPaid.dueDate)) nextChargeAt = monthAfter(lastPaid.dueDate);
    if (nextChargeAt?.getTime() !== subscription.nextChargeAt?.getTime()) {
      await tx.subscription.update({ where: { id: subscriptionId }, data: { nextChargeAt } });
    }

    const unpaid = await tx.payment.findFirst({
      where: {
        ...current,
        status: { in: UNPAID },
        ...(!pix && lastPaid?.dueDate ? { OR: [{ status: 'CHARGEBACK' }, { dueDate: null }, { dueDate: { gt: lastPaid.dueDate } }] } : {}),
      },
      orderBy: { dueDate: 'asc' },
    });
    if (unpaid) {
      if (subscription.status === 'OVERDUE' || subscription.status === 'AWAITING_PAYMENT') return false;
      await tx.subscription.update({
        where: { id: subscriptionId },
        data: { status: 'OVERDUE', overdueSince: unpaid.dueDate && unpaid.dueDate < new Date() ? unpaid.dueDate : new Date() },
      });
      return true;
    }

    if (lastPaid && (subscription.status !== 'ACTIVE' || subscription.overdueSince)) {
      await tx.subscription.update({ where: { id: subscriptionId }, data: { status: 'ACTIVE', overdueSince: null } });
    }
    return false;
  }

  /**
   * Paid at the very moment the subscription was being ended (cancelled, or closed after the grace days): the month
   * is theirs. With another subscription already running there is nothing to give, so it is logged to be refunded.
   */
  private async creditEnded(tx: Tx, subscriptionId: string, chargeId: string, paidAt: Date | null): Promise<void> {
    const s = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
    if (s.asaasSubscriptionId) {
      this.logger.error(`Payment ${chargeId} is of an ended subscription, with another one running: refund it in Asaas`);
      return;
    }
    const from = Math.max((paidAt ?? new Date()).getTime(), s.accessUntil?.getTime() ?? 0, s.trialEndsAt.getTime());
    await tx.subscription.update({
      where: { id: subscriptionId },
      data: { status: 'CANCELLED', accessUntil: startOfBrasiliaDay(monthAfter(new Date(from))), overdueSince: null },
    });
  }
}

/** The same day of the next month (the last day when that month is shorter), as an Asaas date at noon in Brasília. */
export function monthAfter(date: Date): Date {
  const [year, month, day] = toAsaasDate(date).split('-').map(Number);
  const next = new Date(Date.UTC(year, month, 1)); // month is 1-based, so this is the 1st of the next month
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return fromAsaasDate(`${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(Math.min(day, lastDay))}`)!;
}
