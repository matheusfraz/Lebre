import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService } from '../../database/prisma.service';
import type { Plan } from '../../generated/prisma/enums.js';
import { fromAsaasDate, toAsaasDate } from '../../integrations/asaas/asaas-dates';
import { AsaasRejectedError, AsaasService, AsaasUnavailableError, type AsaasCustomerInput } from '../../integrations/asaas/asaas.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CapacityService } from '../professionals/capacity.service';
import { ProfessionalsService } from '../professionals/professionals.service';
import { isValidCpf } from '../professionals/cpf';
import { addressNumberOf, expiresBefore } from './card';
import { ActivateSubscriptionDto } from './dto/activate-subscription.dto';

/**
 * A card registration older than this is considered finished or abandoned and can be retried. Longer than
 * the Asaas request timeout, so a retry never runs while the first request may still reach Asaas.
 */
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

  /** The subscription row, for the operations below. */
  private async find(professionalId: string) {
    const subscription = await this.prisma.subscription.findUnique({ where: { professionalId } });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return subscription;
  }

  /** What the app shows: status, dates, the card (brand and last digits only) and whether the CPF is still needed. */
  async getMine(pro: AuthUser) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { professionalId: pro.id },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 12 } },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    const cpfOnFile = (await this.professionals.getCpf(pro.id)) !== null;
    return {
      id: subscription.id,
      plan: subscription.plan,
      status: subscription.status,
      trialEndsAt: subscription.trialEndsAt,
      nextChargeAt: subscription.nextChargeAt,
      overdueSince: subscription.overdueSince,
      accessUntil: subscription.accessUntil,
      price: this.priceOf(subscription.plan),
      card: subscription.asaasSubscriptionId ? { brand: subscription.cardBrand, last4: subscription.cardLast4 } : null,
      cpfOnFile,
      payments: subscription.payments.map((p) => ({
        id: p.id,
        amountCents: p.amountCents,
        status: p.status,
        paidAt: p.paidAt,
        dueDate: p.dueDate,
      })),
    };
  }

  /**
   * Card registration: creates the monthly card subscription in Asaas, which checks the card right away.
   * During the free period nothing is charged now; the first charge is on the day the free period ends.
   *
   * Money safety:
   * - A second call while the first is still talking to Asaas is refused (claim on the row), so a double
   *   tap cannot create two subscriptions.
   * - Before creating, Asaas is asked for a subscription already made for this row (a request whose answer
   *   was lost), which is then used instead of creating another.
   * - When Asaas gives no clear answer, the claim is kept until it expires, so nobody retries before the
   *   first request has surely finished; the next try finds what it created.
   * - The card is sent to Asaas in this request only: it is never saved, logged or returned.
   */
  async activate(pro: AuthUser, dto: ActivateSubscriptionDto, ip: string) {
    const subscription = await this.find(pro.id);
    if (subscription.asaasSubscriptionId) {
      throw new ConflictException({ message: 'Subscription is already active', code: 'already_active' });
    }

    const now = new Date();
    const inTrial = subscription.trialEndsAt > now;
    // Cancelled before with time left (a month already paid): the new card is first charged when it runs out.
    const paidUntil =
      subscription.status === 'CANCELLED' && subscription.accessUntil && subscription.accessUntil > now ? subscription.accessUntil : null;
    const firstCharge = inTrial ? subscription.trialEndsAt : (paidUntil ?? now);
    if (expiresBefore(dto.expiryMonth, dto.expiryYear, now)) {
      throw new UnprocessableEntityException({ message: 'The card has expired', code: 'card_expired' });
    }
    if (expiresBefore(dto.expiryMonth, dto.expiryYear, firstCharge)) {
      throw new UnprocessableEntityException({
        message: 'The card expires before the first charge',
        code: 'card_expires_before_first_charge',
      });
    }

    // The professional's CPF: the one on file, or the one typed now (saved for the verification too).
    const cpfOnFile = await this.professionals.getCpf(pro.id);
    if (cpfOnFile && dto.cpf && dto.cpf !== cpfOnFile) {
      throw new ConflictException({ message: 'The CPF differs from the one on file', code: 'cpf_mismatch' });
    }
    const cpf = cpfOnFile ?? dto.cpf;
    if (!cpf) throw new BadRequestException({ message: 'Your CPF is required', code: 'cpf_required' });
    if (!isValidCpf(cpf)) throw new BadRequestException({ message: 'Invalid CPF', code: 'invalid_cpf' });
    const holderCpf = dto.holderCpf ?? cpf;
    if (!isValidCpf(holderCpf)) throw new BadRequestException({ message: 'Invalid card holder CPF', code: 'invalid_holder_cpf' });

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: pro.id } });
    const address =
      (await this.prisma.address.findFirst({ where: { userId: pro.id, isDefault: true } })) ??
      (await this.prisma.address.findFirst({ where: { userId: pro.id }, orderBy: { createdAt: 'asc' } }));
    const postalCode = address?.zipCode?.replace(/\D/g, '');
    if (!address || !postalCode || postalCode.length !== 8) {
      throw new BadRequestException({ message: 'Add an address with a CEP first', code: 'address_required' });
    }
    if (!user.email || !user.phone) {
      throw new BadRequestException({ message: 'Add your e-mail and phone first', code: 'contact_required' });
    }
    const value = this.price(subscription.plan);

    if (!cpfOnFile) await this.professionals.saveCpf(pro.id, cpf);

    const claimed = await this.prisma.subscription.updateMany({
      where: {
        id: subscription.id,
        asaasSubscriptionId: null,
        OR: [{ activationStartedAt: null }, { activationStartedAt: { lt: new Date(Date.now() - ACTIVATION_CLAIM_MS) } }],
      },
      data: { activationStartedAt: new Date() },
    });
    if (claimed.count === 0) {
      const current = await this.find(pro.id);
      throw new ConflictException(
        current.asaasSubscriptionId
          ? { message: 'Subscription is already active', code: 'already_active' }
          : { message: 'Card registration already in progress', code: 'activation_in_progress' },
      );
    }

    let releaseClaim = true;
    try {
      const customerId = await this.customerFor(pro.id, subscription.asaasCustomerId, subscription.id, {
        name: user.name || dto.holderName,
        cpfCnpj: cpf,
        mobilePhone: user.phone.replace(/^\+55/, ''),
        email: user.email,
        externalReference: pro.id,
      });

      // A subscription an earlier attempt created (its answer was lost) is used as is: its card may not be this one.
      const earlier = await this.asaas.findActiveSubscription(subscription.id);
      const created =
        earlier ??
        (await this.asaas.createSubscription({
          customer: customerId,
          value,
          nextDueDate: toAsaasDate(firstCharge),
          description: `Assinatura Lebre (${subscription.plan === 'PLUS' ? '6' : '3'} vagas)`,
          creditCard: {
            holderName: dto.holderName.trim(),
            number: dto.number,
            expiryMonth: String(dto.expiryMonth).padStart(2, '0'),
            expiryYear: String(dto.expiryYear),
            ccv: dto.ccv,
          },
          creditCardHolderInfo: {
            name: dto.holderName.trim(),
            email: user.email,
            cpfCnpj: holderCpf,
            postalCode,
            addressNumber: addressNumberOf(address.text),
            mobilePhone: user.phone.replace(/^\+55/, ''),
          },
          remoteIp: ip,
          externalReference: subscription.id,
        }));

      // Not `created.nextDueDate`: Asaas creates the first charge with the subscription and that field already
      // points to the month after it. A new subscription is first charged on the date sent; one reused from an
      // earlier attempt, on its pending charge.
      const firstDue = (earlier && (await this.asaas.nextPendingDueDate(earlier.id))) || toAsaasDate(firstCharge);

      await this.prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          asaasSubscriptionId: created.id,
          nextChargeAt: fromAsaasDate(firstDue),
          status: inTrial ? 'TRIAL' : 'ACTIVE',
          cardBrand: created.creditCard?.creditCardBrand ?? null,
          cardLast4: (created.creditCard?.creditCardNumber ?? (earlier ? null : dto.number))?.slice(-4) ?? null,
          activationStartedAt: null,
          accessUntil: null,
        },
      });
      releaseClaim = false;
      return this.getMine(pro);
    } catch (error) {
      if (error instanceof AsaasUnavailableError) {
        // Unknown outcome: keep the claim until it expires, so no retry runs alongside a request still in flight.
        releaseClaim = false;
        throw new ServiceUnavailableException({ message: 'Could not confirm with the billing provider', code: 'billing_unavailable' });
      }
      if (error instanceof AsaasRejectedError) {
        throw new UnprocessableEntityException(
          isCardDecline(error)
            ? { message: 'The card was declined', code: 'card_declined' }
            : { message: 'The billing provider refused the data', code: 'billing_rejected' },
        );
      }
      throw error;
    } finally {
      if (releaseClaim) {
        await this.prisma.subscription.update({ where: { id: subscription.id }, data: { activationStartedAt: null } });
      }
    }
  }

  /** The Asaas customer of this professional: the one saved, one created before whose answer was lost, or a new one. */
  private async customerFor(
    professionalId: string,
    saved: string | null,
    subscriptionId: string,
    input: AsaasCustomerInput,
  ): Promise<string> {
    if (saved) return saved;
    const customerId = (await this.asaas.findCustomer(professionalId))?.id ?? (await this.asaas.createCustomer(input)).id;
    // Saved right away, so a retry after a failure reuses the customer instead of creating another.
    await this.prisma.subscription.update({ where: { id: subscriptionId }, data: { asaasCustomerId: customerId } });
    return customerId;
  }

  async changePlan(pro: AuthUser, plan: Plan) {
    const subscription = await this.find(pro.id);
    if (subscription.plan === plan) return this.getMine(pro);
    if (subscription.asaasSubscriptionId) {
      await this.asaas.updateSubscriptionValue(subscription.asaasSubscriptionId, this.price(plan));
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.professionalProfile.update({ where: { userId: pro.id }, data: { plan } });
      await this.capacity.recompute(pro.id, tx);
      await tx.subscription.update({ where: { id: subscription.id }, data: { plan } });
    });
    return this.getMine(pro);
  }

  /**
   * Cancels the card subscription (Perfil > Assinatura). Nothing is charged after this, and the professional
   * keeps what is already theirs: during the free period it stays free until its last day (then, as anyone
   * without a card, they are warned and paused); with a month already paid, they work until it ends.
   * A payment that is late is not owed time: they are paused at once.
   */
  async cancel(pro: AuthUser) {
    const subscription = await this.find(pro.id);
    if (subscription.asaasSubscriptionId) await this.asaas.cancelSubscription(subscription.asaasSubscriptionId);
    const now = new Date();
    const noCard = { asaasSubscriptionId: null, nextChargeAt: null, cardBrand: null, cardLast4: null };
    if (subscription.status === 'TRIAL' && subscription.trialEndsAt > now) {
      await this.prisma.subscription.update({ where: { id: subscription.id }, data: { ...noCard, accessUntil: null } });
    } else {
      const paidUntil =
        subscription.status === 'ACTIVE' && subscription.nextChargeAt && subscription.nextChargeAt > now ? subscription.nextChargeAt : null;
      await this.prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          ...noCard,
          status: 'CANCELLED',
          accessUntil: paidUntil ?? (subscription.status === 'CANCELLED' ? subscription.accessUntil : null),
        },
      });
    }
    return this.getMine(pro);
  }

  /**
   * Daily: warn professionals whose free period is ending. Without a card, 30, 7 and 1 days before (the
   * terms promise a warning; after the last day they are paused until they register one), only those already
   * verified, since the others do not get orders anyway. With a card, 7 days before: when the first charge
   * comes and how much.
   */
  async processTrialWarnings(): Promise<number> {
    const now = Date.now();
    const day = 24 * 3600_000;
    const endingIn = (days: number) => ({ gt: new Date(now + (days - 1) * day), lte: new Date(now + days * day) });
    let warned = 0;

    for (const days of BusinessRules.TRIAL_WARNING_DAYS) {
      const withoutCard = await this.prisma.subscription.findMany({
        where: { status: 'TRIAL', asaasSubscriptionId: null, trialEndsAt: endingIn(days), professional: { verifiedAt: { not: null } } },
        select: { professionalId: true },
      });
      const when = days === 1 ? 'amanhã' : `em ${days} dias`;
      await this.notifications.enqueue(
        withoutCard.map((s) => s.professionalId),
        {
          type: 'subscription.trial_ending',
          title: `Seu período grátis acaba ${when}`,
          body: 'Cadastre o cartão para continuar aparecendo para os clientes e recebendo pedidos.',
        },
      );
      warned += withoutCard.length;
    }

    const days = BusinessRules.FIRST_CHARGE_WARNING_DAY;
    const withCard = await this.prisma.subscription.findMany({
      where: { status: 'TRIAL', asaasSubscriptionId: { not: null }, trialEndsAt: endingIn(days) },
      select: { professionalId: true, plan: true },
    });
    for (const plan of ['STANDARD', 'PLUS'] as const) {
      const ids = withCard.filter((s) => s.plan === plan).map((s) => s.professionalId);
      if (!ids.length) continue;
      await this.notifications.enqueue(ids, {
        type: 'subscription.first_charge_soon',
        title: `Seu período grátis acaba em ${days} dias`,
        body: `A primeira cobrança de R$ ${this.priceOf(plan) ?? ''} no seu cartão é daqui a ${days} dias. Para cancelar, vá em Perfil > Assinatura.`,
      });
    }
    return warned + withCard.length;
  }

  /** Monthly price of a plan, or null while the plan has no price set. */
  private priceOf(plan: Plan): number | null {
    const value =
      plan === 'PLUS' ? this.config.get<number>('SUBSCRIPTION_PRICE_PLUS') : this.config.get<number>('SUBSCRIPTION_PRICE_STANDARD', 20);
    return value ? Number(value) : null;
  }

  private price(plan: Plan): number {
    const value = this.priceOf(plan);
    if (!value) throw new BadRequestException('This plan is not available yet');
    return value;
  }
}

/**
 * Whether Asaas refused because of the card. The sandbox answers a declined card with the generic code
 * `invalid_action` and "Transação não autorizada..." (checked on 12/12/2026), so the description counts too.
 */
function isCardDecline(error: AsaasRejectedError): boolean {
  return error.codes.includes('invalid_creditCard') || error.descriptions.some((d) => /n[aã]o autorizad/i.test(d));
}
