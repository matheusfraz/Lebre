import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService } from '../../database/prisma.service';
import type { PaymentStatus, Plan } from '../../generated/prisma/enums.js';
import { AsaasService } from '../../integrations/asaas/asaas.service';
import { EncryptionService } from '../../integrations/crypto/encryption.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CapacityService } from '../professionals/capacity.service';
import { ActivateSubscriptionDto } from './dto/activate-subscription.dto';
import type { AsaasWebhookDto } from './dto/asaas-webhook.dto';

const PAYMENT_STATUS: Record<string, PaymentStatus> = {
  PAYMENT_CREATED: 'PENDING',
  PAYMENT_CONFIRMED: 'CONFIRMED',
  PAYMENT_RECEIVED: 'RECEIVED',
  PAYMENT_OVERDUE: 'OVERDUE',
  PAYMENT_REFUNDED: 'REFUNDED',
  PAYMENT_CREDIT_CARD_CAPTURE_REFUSED: 'FAILED',
};

const toDate = (value?: string | null) => (value ? new Date(`${value}T12:00:00-03:00`) : null);
const ymd = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Professional subscription billed by Asaas: free trial, then a monthly card charge.
 * Asaas keeps the card and reports every payment through the webhook.
 */
@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly asaas: AsaasService,
    private readonly encryption: EncryptionService,
    private readonly notifications: NotificationsService,
    private readonly capacity: CapacityService,
    private readonly config: ConfigService,
  ) {}

  async getMine(pro: AuthUser) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { professionalId: pro.id },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 12 } },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return subscription;
  }

  /** Card registration, usually in the last 7 days of the trial. The first charge is on the trial end date. */
  async activate(pro: AuthUser, dto: ActivateSubscriptionDto, ip: string) {
    const subscription = await this.getMine(pro);
    if (subscription.asaasSubscriptionId && subscription.status !== 'CANCELLED') {
      throw new BadRequestException('Subscription is already active');
    }
    const profile = await this.prisma.professionalProfile.findUniqueOrThrow({
      where: { userId: pro.id },
      include: { user: true },
    });
    if (!profile.cpfEncrypted) throw new BadRequestException('Send your CPF in the verification step first');

    const customerId =
      subscription.asaasCustomerId ??
      (
        await this.asaas.createCustomer({
          name: dto.holderName || profile.user.name || 'Profissional Lebre',
          cpfCnpj: this.encryption.decrypt(profile.cpfEncrypted),
          mobilePhone: profile.user.phone?.replace(/^\+55/, '') ?? undefined,
          email: profile.user.email ?? undefined,
          externalReference: pro.id,
        })
      ).id;

    const firstCharge = subscription.trialEndsAt > new Date() ? subscription.trialEndsAt : new Date();
    const created = await this.asaas.createSubscription({
      customer: customerId,
      value: this.price(subscription.plan),
      nextDueDate: ymd(firstCharge),
      description: `Assinatura Lebre (${subscription.plan === 'PLUS' ? '6' : '3'} vagas)`,
      creditCardToken: dto.creditCardToken,
      remoteIp: ip,
      externalReference: subscription.id,
    });

    return this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        asaasCustomerId: customerId,
        asaasSubscriptionId: created.id,
        nextChargeAt: toDate(created.nextDueDate),
        status: subscription.trialEndsAt > new Date() ? 'TRIAL' : 'ACTIVE',
      },
    });
  }

  async changePlan(pro: AuthUser, plan: Plan) {
    const subscription = await this.getMine(pro);
    if (subscription.plan === plan) return subscription;
    if (subscription.asaasSubscriptionId) {
      await this.asaas.updateSubscriptionValue(subscription.asaasSubscriptionId, this.price(plan));
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.professionalProfile.update({ where: { userId: pro.id }, data: { plan } });
      await this.capacity.recompute(pro.id, tx);
      return tx.subscription.update({ where: { id: subscription.id }, data: { plan } });
    });
  }

  async cancel(pro: AuthUser) {
    const subscription = await this.getMine(pro);
    if (subscription.asaasSubscriptionId) await this.asaas.cancelSubscription(subscription.asaasSubscriptionId);
    return this.prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: 'CANCELLED', asaasSubscriptionId: null, nextChargeAt: null },
    });
  }

  /** Asaas webhook. Idempotent: the same event can arrive more than once. */
  async handleWebhook(token: string | undefined, body: AsaasWebhookDto): Promise<{ received: true }> {
    if (!this.asaas.isValidWebhookToken(token)) throw new UnauthorizedException('Invalid webhook token');
    const payment = body.payment;
    const status = PAYMENT_STATUS[body.event];
    if (!payment?.subscription || !status) return { received: true };

    const subscription = await this.prisma.subscription.findUnique({ where: { asaasSubscriptionId: payment.subscription } });
    if (!subscription) {
      this.logger.warn(`Webhook for unknown subscription ${payment.subscription}`);
      return { received: true };
    }

    await this.prisma.$transaction(async (tx) => {
      const paidAt = toDate(payment.confirmedDate ?? payment.paymentDate);
      await tx.payment.upsert({
        where: { asaasPaymentId: payment.id },
        create: {
          subscriptionId: subscription.id,
          asaasPaymentId: payment.id,
          amountCents: Math.round(payment.value * 100),
          status,
          dueDate: toDate(payment.dueDate),
          paidAt,
        },
        update: { status, paidAt },
      });

      if (status === 'CONFIRMED' || status === 'RECEIVED') {
        await tx.subscription.update({
          where: { id: subscription.id },
          data: { status: 'ACTIVE', overdueSince: null },
        });
      } else if (status === 'OVERDUE' || status === 'FAILED') {
        await tx.subscription.update({
          where: { id: subscription.id },
          data: { status: 'OVERDUE', overdueSince: subscription.overdueSince ?? new Date() },
        });
        await this.notifications.enqueue(
          [subscription.professionalId],
          {
            type: 'subscription.payment_failed',
            title: 'Problema na cobrança',
            body: `Atualize seu cartão em até ${BusinessRules.OVERDUE_GRACE_DAYS} dias para continuar recebendo pedidos`,
          },
          tx,
        );
      }
    });
    return { received: true };
  }

  /** Daily: warn professionals whose trial ends in 7 days and who have not registered a card. */
  async processTrialWarnings(): Promise<number> {
    const now = Date.now();
    const day = 24 * 3600_000;
    const ending = await this.prisma.subscription.findMany({
      where: {
        status: 'TRIAL',
        asaasSubscriptionId: null,
        trialEndsAt: { gt: new Date(now + (BusinessRules.TRIAL_WARNING_DAYS - 1) * day), lte: new Date(now + BusinessRules.TRIAL_WARNING_DAYS * day) },
      },
      select: { professionalId: true },
    });
    await this.notifications.enqueue(
      ending.map((s) => s.professionalId),
      {
        type: 'subscription.trial_ending',
        title: `Seu período grátis acaba em ${BusinessRules.TRIAL_WARNING_DAYS} dias`,
        body: 'Cadastre o cartão para continuar recebendo pedidos',
      },
    );
    return ending.length;
  }

  private price(plan: Plan): number {
    const value =
      plan === 'PLUS'
        ? this.config.get<number>('SUBSCRIPTION_PRICE_PLUS')
        : this.config.get<number>('SUBSCRIPTION_PRICE_STANDARD', 20);
    if (!value) throw new BadRequestException('This plan is not available yet');
    return Number(value);
  }
}
