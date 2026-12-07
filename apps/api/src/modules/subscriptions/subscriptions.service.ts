import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService } from '../../database/prisma.service';
import type { Plan } from '../../generated/prisma/enums.js';
import { fromAsaasDate, toAsaasDate } from '../../integrations/asaas/asaas-dates';
import { AsaasService } from '../../integrations/asaas/asaas.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CapacityService } from '../professionals/capacity.service';
import { ProfessionalsService } from '../professionals/professionals.service';
import { ActivateSubscriptionDto } from './dto/activate-subscription.dto';

/** A card registration older than this is considered abandoned and can be retried. */
const ACTIVATION_CLAIM_MS = 2 * 60_000;

/**
 * Professional subscription billed by Asaas: free trial, then a monthly card charge.
 * Asaas keeps the card and reports every payment through the webhook.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly asaas: AsaasService,
    private readonly professionals: ProfessionalsService,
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

  /**
   * Card registration, usually in the last 7 days of the trial. The first charge is on the trial end date.
   * A second call while the first is still talking to Asaas is refused, so a double tap cannot create
   * two subscriptions (and two charges).
   */
  async activate(pro: AuthUser, dto: ActivateSubscriptionDto, ip: string) {
    const subscription = await this.getMine(pro);
    const staleClaim = new Date(Date.now() - ACTIVATION_CLAIM_MS);
    const claimed = await this.prisma.subscription.updateMany({
      where: {
        id: subscription.id,
        asaasSubscriptionId: null,
        OR: [{ activationStartedAt: null }, { activationStartedAt: { lt: staleClaim } }],
      },
      data: { activationStartedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new ConflictException(
        subscription.asaasSubscriptionId ? 'Subscription is already active' : 'Card registration already in progress',
      );
    }

    try {
      const cpf = await this.professionals.getCpf(pro.id);
      if (!cpf) throw new BadRequestException('Send your CPF in the verification step first');
      const user = await this.prisma.user.findUniqueOrThrow({ where: { id: pro.id } });

      let customerId = subscription.asaasCustomerId;
      if (!customerId) {
        customerId = (
          await this.asaas.createCustomer({
            name: dto.holderName || user.name || 'Profissional Lebre',
            cpfCnpj: cpf,
            mobilePhone: user.phone?.replace(/^\+55/, '') ?? undefined,
            email: user.email ?? undefined,
            externalReference: pro.id,
          })
        ).id;
        // Saved right away, so a retry after a failure reuses the customer instead of creating another.
        await this.prisma.subscription.update({ where: { id: subscription.id }, data: { asaasCustomerId: customerId } });
      }

      const inTrial = subscription.trialEndsAt > new Date();
      const created = await this.asaas.createSubscription({
        customer: customerId,
        value: this.price(subscription.plan),
        nextDueDate: toAsaasDate(inTrial ? subscription.trialEndsAt : new Date()),
        description: `Assinatura Lebre (${subscription.plan === 'PLUS' ? '6' : '3'} vagas)`,
        creditCardToken: dto.creditCardToken,
        remoteIp: ip,
        externalReference: subscription.id,
      });

      return await this.prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          asaasSubscriptionId: created.id,
          nextChargeAt: fromAsaasDate(created.nextDueDate),
          status: inTrial ? 'TRIAL' : 'ACTIVE',
          activationStartedAt: null,
        },
      });
    } catch (error) {
      await this.prisma.subscription.update({ where: { id: subscription.id }, data: { activationStartedAt: null } });
      throw error;
    }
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
