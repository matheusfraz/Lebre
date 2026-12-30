import { ConflictException, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService } from '../../database/prisma.service';
import { AsaasRejectedError, AsaasService } from '../../integrations/asaas/asaas.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ChargesService } from './charges.service';
import { daysUntil, pixDueOf } from './pix-window';
import { subscriptionInGoodStanding } from './standing';
import { SubscriptionsService } from './subscriptions.service';

/** Charges a person can still pay. */
const PAYABLE = ['PENDING', 'OVERDUE'];

/**
 * The subscription paid by Pix, month by month: the code to pay, the reminders, and closing what was left unpaid
 * after the grace days. Choosing Pix is in SubscriptionsService; payments arrive through ChargesService.
 */
@Injectable()
export class PixService {
  private readonly logger = new Logger(PixService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly asaas: AsaasService,
    private readonly subscriptions: SubscriptionsService,
    private readonly charges: ChargesService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * The Pix to pay now, or `code: null` with the day it comes out. Asaas is asked first, so a payment whose notice
   * has not arrived is seen here too. Who is paused gets a charge due today in place of the late one: the month
   * counts from the day they are back.
   */
  async code(pro: AuthUser) {
    try {
      let { subscription, charges } = await this.refreshed(pro.id);
      if (!subscriptionInGoodStanding(subscription) && pixDueOf(subscription)?.overdue) {
        await this.subscriptions.choosePix(pro, {}, { renew: true });
        ({ subscription, charges } = await this.refreshed(pro.id));
      }
      const due = pixDueOf(subscription);
      const charge = charges.filter((c) => PAYABLE.includes(c.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
      if (!due?.open || !charge) return { due, code: null };

      const pix = await this.asaas.getPixCode(charge.id);
      return { due, code: { amountCents: Math.round(charge.value * 100), payload: pix.payload, qrCodeBase64: pix.encodedImage } };
    } catch (error) {
      if (error instanceof AsaasRejectedError || !(error instanceof HttpException) || error.getStatus() === 502) {
        this.logger.error(`Pix code not available: ${String(error)}`);
        throw new ServiceUnavailableException({ message: 'The Pix code is not available right now', code: 'pix_unavailable' });
      }
      throw error;
    }
  }

  private async refreshed(professionalId: string) {
    const find = () => this.prisma.subscription.findUnique({ where: { professionalId } });
    const subscription = await find();
    if (!subscription?.asaasSubscriptionId || subscription.billingMethod !== 'PIX') {
      throw new ConflictException({ message: 'The subscription is not paid by Pix', code: 'pix_not_chosen' });
    }
    const charges = await this.charges.refresh(subscription);
    return { subscription: (await find())!, charges };
  }

  /**
   * Every hour: asks Asaas about every Pix past its due date (in case a notice was lost) and, for who is paused,
   * removes the charge, so no debt piles up month after month. They choose how to pay again to come back.
   */
  async processLate(): Promise<number> {
    const late = await this.prisma.subscription.findMany({
      where: { billingMethod: 'PIX', asaasSubscriptionId: { not: null }, nextChargeAt: { lt: new Date() } },
    });
    let closed = 0;
    for (const { id, nextChargeAt } of late) {
      if (daysUntil(nextChargeAt!) >= 0) continue;
      try {
        const before = await this.prisma.subscription.findUniqueOrThrow({ where: { id } });
        await this.charges.refresh(before);
        const s = await this.prisma.subscription.findUniqueOrThrow({ where: { id } });
        if (!s.asaasSubscriptionId || s.billingMethod !== 'PIX' || !pixDueOf(s)?.overdue || subscriptionInGoodStanding(s)) continue;
        await this.asaas.cancelSubscription(s.asaasSubscriptionId);
        // Only if it is still the same one: the person may have just asked for a new code.
        const { count } = await this.prisma.subscription.updateMany({
          where: { id, asaasSubscriptionId: s.asaasSubscriptionId },
          data: {
            status: 'CANCELLED',
            asaasSubscriptionId: null,
            billingMethod: null,
            nextChargeAt: null,
            overdueSince: null,
            accessUntil: null,
          },
        });
        closed += count;
      } catch (error) {
        this.logger.error(`Late Pix of subscription ${id} not processed: ${String(error)}`);
      }
    }
    return closed;
  }

  /** Daily: the code is out, the due date is today, and the last day before the pause. */
  async processReminders(): Promise<number> {
    const day = 86_400_000;
    const lastDay = BusinessRules.OVERDUE_GRACE_DAYS - 1;
    const due = await this.prisma.subscription.findMany({
      where: {
        billingMethod: 'PIX',
        status: { in: ['TRIAL', 'ACTIVE', 'OVERDUE'] },
        nextChargeAt: {
          gt: new Date(Date.now() - (lastDay + 2) * day),
          lt: new Date(Date.now() + (BusinessRules.PIX_CODE_DAYS_BEFORE + 2) * day),
        },
      },
      select: { professionalId: true, nextChargeAt: true, plan: true },
    });
    let reminded = 0;
    for (const s of due) {
      const price = this.subscriptions.priceLabel(s.plan);
      const message = {
        [BusinessRules.PIX_CODE_DAYS_BEFORE]: {
          type: 'subscription.pix_ready' as const,
          title: 'Seu Pix da assinatura está pronto',
          body: `São ${price}, com vencimento em ${BusinessRules.PIX_CODE_DAYS_BEFORE} dias. Copie o código em Perfil > Assinatura.`,
        },
        0: {
          type: 'subscription.pix_due' as const,
          title: 'Seu Pix da assinatura vence hoje',
          body: `Pague ${price} para continuar recebendo pedidos. O código está em Perfil > Assinatura.`,
        },
        [-lastDay]: {
          type: 'subscription.pix_due' as const,
          title: 'Último dia para pagar sua assinatura',
          body: 'Sem o Pix, a partir de amanhã você para de receber pedidos novos. O código está em Perfil > Assinatura.',
        },
      }[daysUntil(s.nextChargeAt!)];
      if (!message) continue;
      await this.notifications.enqueueOncePerDay([s.professionalId], message);
      reminded += 1;
    }
    return reminded;
  }
}
