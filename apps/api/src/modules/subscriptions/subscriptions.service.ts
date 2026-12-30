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
import type { Subscription as SubscriptionRow } from '../../generated/prisma/client.js';
import type { BillingMethod, Plan } from '../../generated/prisma/enums.js';
import { fromAsaasDate, toAsaasDate } from '../../integrations/asaas/asaas-dates';
import {
  AsaasRejectedError,
  AsaasService,
  AsaasUnavailableError,
  type AsaasBillingType,
  type AsaasCustomerInput,
  type AsaasSubscription,
  type AsaasSubscriptionInput,
} from '../../integrations/asaas/asaas.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CapacityService } from '../professionals/capacity.service';
import { ProfessionalsService } from '../professionals/professionals.service';
import { isValidCpf } from '../professionals/cpf';
import { accessEndOf, billingPeriodOf, endedState, firstChargeOf, startedState } from './billing-period';
import { addressNumberOf, expiresBefore } from './card';
import { ChargesService } from './charges.service';
import { ActivateSubscriptionDto } from './dto/activate-subscription.dto';
import { ChoosePixDto } from './dto/choose-pix.dto';
import { daysUntil, pixDueOf } from './pix-window';

/**
 * A card registration older than this is considered finished or abandoned and can be retried. Longer than
 * the Asaas request timeout, so a retry never runs while the first request may still reach Asaas.
 */
const ACTIVATION_CLAIM_MS = 2 * 60_000;

const ASAAS_BILLING_TYPE: Record<BillingMethod, AsaasBillingType> = { CARD: 'CREDIT_CARD', PIX: 'PIX' };

/**
 * Professional subscription billed by Asaas: free trial, then a monthly charge, on the card or by Pix.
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
    private readonly charges: ChargesService,
    private readonly config: ConfigService,
  ) {}

  /** The subscription row, for the operations below. */
  private async find(professionalId: string) {
    const subscription = await this.prisma.subscription.findUnique({ where: { professionalId } });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return subscription;
  }

  /** What the app shows: status, dates, the way to pay (the card's brand and last digits only, or the next Pix) and whether the CPF is still needed. */
  async getMine(pro: Pick<AuthUser, 'id'>) {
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
      methods: this.methods(),
      billingMethod: subscription.billingMethod,
      pix: pixDueOf(subscription),
      card: subscription.billingMethod === 'CARD' ? { brand: subscription.cardBrand, last4: subscription.cardLast4 } : null,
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
   * Who pays by Pix changes to the card here: the Pix subscription ends and the card is first charged when the
   * time already paid runs out. The card is sent to Asaas in this request only: it is never saved, logged or returned.
   */
  async activate(pro: AuthUser, dto: ActivateSubscriptionDto, ip: string) {
    this.assertMethodOffered('CARD');
    const subscription = await this.current(pro, 'CARD');
    const now = new Date();
    if (expiresBefore(dto.expiryMonth, dto.expiryYear, now)) {
      throw new UnprocessableEntityException({ message: 'The card has expired', code: 'card_expired' });
    }
    if (expiresBefore(dto.expiryMonth, dto.expiryYear, firstChargeOf(billingPeriodOf(subscription, now), now))) {
      throw new UnprocessableEntityException({
        message: 'The card expires before the first charge',
        code: 'card_expires_before_first_charge',
      });
    }

    const { cpf, save } = await this.cpfFor(pro.id, dto.cpf);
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
    const { email, phone } = user;
    if (!email || !phone) {
      throw new BadRequestException({ message: 'Add your e-mail and phone first', code: 'contact_required' });
    }
    const mobilePhone = phone.replace(/^\+55/, '');
    if (save) await save();

    return this.start(pro, subscription, 'CARD', {
      customer: { name: user.name || dto.holderName, cpfCnpj: cpf, mobilePhone, email, externalReference: pro.id },
      create: (common) =>
        this.asaas.createSubscription({
          ...common,
          creditCard: {
            holderName: dto.holderName.trim(),
            number: dto.number,
            expiryMonth: String(dto.expiryMonth).padStart(2, '0'),
            expiryYear: String(dto.expiryYear),
            ccv: dto.ccv,
          },
          creditCardHolderInfo: {
            name: dto.holderName.trim(),
            email,
            cpfCnpj: holderCpf,
            postalCode,
            addressNumber: addressNumberOf(address.text),
            mobilePhone,
          },
          remoteIp: ip,
        }),
      typedLast4: dto.number.slice(-4),
    });
  }

  /**
   * Paying by Pix: creates the monthly Pix subscription in Asaas, which makes one charge a month for the person to
   * pay (its code comes from PixService). Nothing is paid now during the free period or a month already paid. With
   * no time left, the professional stays paused until the first Pix arrives.
   * Also changes from the card to Pix, and with `renew` replaces a Pix charge left unpaid with one due today.
   */
  async choosePix(pro: AuthUser, dto: ChoosePixDto, { renew = false } = {}) {
    if (!renew) this.assertMethodOffered('PIX');
    const subscription = await this.current(pro, 'PIX', renew);
    const { cpf, save } = await this.cpfFor(pro.id, dto.cpf);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: pro.id } });
    if (!user.name || !user.email || !user.phone) {
      throw new BadRequestException({ message: 'Add your name, e-mail and phone first', code: 'contact_required' });
    }
    if (save) await save();

    return this.start(pro, subscription, 'PIX', {
      customer: {
        name: user.name,
        cpfCnpj: cpf,
        mobilePhone: user.phone.replace(/^\+55/, ''),
        email: user.email,
        externalReference: pro.id,
      },
      create: (common) => this.asaas.createPixSubscription(common),
    });
  }

  /** The ways to pay offered in the Android app now (SUBSCRIPTION_METHODS). */
  private methods(): BillingMethod[] {
    const offered = this.config.get<string>('SUBSCRIPTION_METHODS', 'CARD,PIX').split(',');
    return (['CARD', 'PIX'] as const).filter((method) => offered.includes(method));
  }

  private assertMethodOffered(method: BillingMethod) {
    if (!this.methods().includes(method)) {
      throw new ConflictException({ message: 'This way to pay is not available', code: 'method_unavailable' });
    }
  }

  /**
   * The subscription about to be paid with `method`, up to date with Asaas when another one is being replaced, so a
   * payment made a moment ago is never thrown away. Refused when it is already paid that way, or while a card charge
   * of today may be on its way.
   */
  private async current(pro: AuthUser, method: BillingMethod, renew = false) {
    const subscription = await this.find(pro.id);
    if (!subscription.asaasSubscriptionId) return subscription;
    if (subscription.billingMethod === method && !renew) {
      throw new ConflictException({ message: 'Subscription is already active', code: 'already_active' });
    }
    await this.charges.refresh(subscription);
    const fresh = await this.find(pro.id);
    if (fresh.billingMethod === 'CARD' && fresh.status !== 'OVERDUE' && fresh.nextChargeAt && daysUntil(fresh.nextChargeAt) <= 0) {
      throw new ConflictException({ message: 'The card is being charged today', code: 'charge_in_progress' });
    }
    return fresh;
  }

  /** The professional's CPF: the one on file, or the one typed now, which `save` keeps for the verification too. */
  private async cpfFor(professionalId: string, typed?: string) {
    const onFile = await this.professionals.getCpf(professionalId);
    if (onFile && typed && typed !== onFile) {
      throw new ConflictException({ message: 'The CPF differs from the one on file', code: 'cpf_mismatch' });
    }
    const cpf = onFile ?? typed;
    if (!cpf) throw new BadRequestException({ message: 'Your CPF is required', code: 'cpf_required' });
    if (!isValidCpf(cpf)) throw new BadRequestException({ message: 'Invalid CPF', code: 'invalid_cpf' });
    return { cpf, save: onFile ? null : () => this.professionals.saveCpf(professionalId, cpf) };
  }

  /**
   * Starts the Asaas subscription of the chosen way to pay, ending the one before if there is one.
   *
   * Money safety:
   * - A second call while the first is still talking to Asaas is refused (claim on the row), so a double
   *   tap cannot create two subscriptions.
   * - The subscription before is ended in Asaas first, so two never charge at once. If the new one is then
   *   refused (a declined card), the time already paid, free or of grace is kept.
   * - Before creating, Asaas is asked for a subscription already made for this row (a request whose answer
   *   was lost), which is then used instead of creating another, or ended if it is of the other way to pay.
   * - When Asaas gives no clear answer, the claim is kept until it expires, so nobody retries before the
   *   first request has surely finished; the next try finds what it created.
   */
  private async start(
    pro: AuthUser,
    subscription: SubscriptionRow,
    method: BillingMethod,
    choice: {
      customer: AsaasCustomerInput;
      create: (common: AsaasSubscriptionInput) => Promise<AsaasSubscription>;
      typedLast4?: string;
    },
  ) {
    const value = this.price(subscription.plan);
    const claimed = await this.prisma.subscription.updateMany({
      where: {
        id: subscription.id,
        asaasSubscriptionId: subscription.asaasSubscriptionId,
        OR: [{ activationStartedAt: null }, { activationStartedAt: { lt: new Date(Date.now() - ACTIVATION_CLAIM_MS) } }],
      },
      data: { activationStartedAt: new Date() },
    });
    if (claimed.count === 0) {
      const now = await this.find(pro.id);
      throw new ConflictException(
        now.asaasSubscriptionId && now.billingMethod === method && now.asaasSubscriptionId !== subscription.asaasSubscriptionId
          ? { message: 'Subscription is already active', code: 'already_active' }
          : { message: 'Card registration already in progress', code: 'activation_in_progress' },
      );
    }

    const period = billingPeriodOf(subscription);
    const firstCharge = firstChargeOf(period);
    let releaseClaim = true;
    try {
      if (subscription.asaasSubscriptionId) {
        await this.asaas.cancelSubscription(subscription.asaasSubscriptionId);
        await this.prisma.subscription.update({ where: { id: subscription.id }, data: endedState(period) });
      }

      const customer = await this.customerFor(pro.id, subscription.asaasCustomerId, subscription.id, choice.customer);

      // A subscription an earlier attempt created (its answer was lost) is used as is: its card may not be this one.
      let earlier = await this.asaas.findActiveSubscription(subscription.id);
      if (earlier && earlier.billingType !== ASAAS_BILLING_TYPE[method]) {
        await this.asaas.cancelSubscription(earlier.id);
        earlier = null;
      }
      const created =
        earlier ??
        (await choice.create({
          customer,
          value,
          nextDueDate: toAsaasDate(firstCharge),
          description: `Assinatura Lebre (${subscription.plan === 'PLUS' ? '6' : '3'} vagas)`,
          externalReference: subscription.id,
        }));

      // Not `created.nextDueDate`: Asaas creates the first charge with the subscription and that field already
      // points to the month after it. A new subscription is first charged on the date sent; one reused from an
      // earlier attempt, on its pending charge.
      const firstDue = (earlier && (await this.asaas.nextPendingDueDate(earlier.id))) || toAsaasDate(firstCharge);

      await this.prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          ...startedState(method, period),
          asaasSubscriptionId: created.id,
          billingMethod: method,
          nextChargeAt: fromAsaasDate(firstDue),
          cardBrand: created.creditCard?.creditCardBrand ?? null,
          cardLast4: (created.creditCard?.creditCardNumber ?? (earlier ? null : choice.typedLast4))?.slice(-4) ?? null,
          activationStartedAt: null,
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
          method === 'CARD' && isCardDecline(error)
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
    // Cancelled with paid days left: another plan would come with nothing paying for it.
    if (subscription.status === 'CANCELLED' && subscription.accessUntil && subscription.accessUntil > new Date()) {
      throw new ConflictException({ message: 'Reative a assinatura antes de trocar de plano.', code: 'subscription_cancelled' });
    }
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
   * Cancels the subscription, card or Pix (Perfil > Assinatura). Nothing is charged after this, and the professional
   * keeps what is already theirs: during the free period it stays free until its last day (then, as anyone
   * without a card, they are warned and paused); with a month already paid, they work until the end of its last day (`accessEndOf`).
   * A payment that is late is not owed time: they are paused at once.
   */
  async cancel(pro: Pick<AuthUser, 'id'>) {
    let subscription = await this.find(pro.id);
    if (subscription.asaasSubscriptionId) {
      // A payment made a moment ago counts before anything is taken away.
      await this.charges.refresh(subscription);
      subscription = await this.find(pro.id);
    }
    if (subscription.asaasSubscriptionId) await this.asaas.cancelSubscription(subscription.asaasSubscriptionId);
    const now = new Date();
    const noCard = { asaasSubscriptionId: null, billingMethod: null, nextChargeAt: null, cardBrand: null, cardLast4: null };
    if (subscription.status === 'TRIAL' && subscription.trialEndsAt > now) {
      await this.prisma.subscription.update({ where: { id: subscription.id }, data: { ...noCard, status: 'TRIAL', accessUntil: null } });
    } else {
      const monthEnd = subscription.status === 'ACTIVE' && subscription.nextChargeAt ? accessEndOf(subscription.nextChargeAt) : null;
      const paidUntil = monthEnd && monthEnd > now ? monthEnd : null;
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
   * Daily: warn professionals whose free period is ending. Without a way to pay, 30, 7 and 1 days before (the
   * terms promise a warning; after the last day they are paused until they choose one), only those already
   * verified, since the others do not get orders anyway. With a card or Pix, 7 days before: when the first
   * charge comes and how much.
   */
  async processTrialWarnings(): Promise<number> {
    const now = Date.now();
    const day = 24 * 3600_000;
    const endingIn = (days: number) => ({ gt: new Date(now + (days - 1) * day), lte: new Date(now + days * day) });
    let warned = 0;

    for (const days of BusinessRules.TRIAL_WARNING_DAYS) {
      const undecided = await this.prisma.subscription.findMany({
        where: { status: 'TRIAL', asaasSubscriptionId: null, trialEndsAt: endingIn(days), professional: { verifiedAt: { not: null } } },
        select: { professionalId: true },
      });
      const when = days === 1 ? 'amanhã' : `em ${days} dias`;
      await this.notifications.enqueue(
        undecided.map((s) => s.professionalId),
        {
          type: 'subscription.trial_ending',
          title: `Seu período grátis acaba ${when}`,
          body: 'Escolha como pagar a assinatura para continuar aparecendo para os clientes e recebendo pedidos.',
        },
      );
      warned += undecided.length;
    }

    const days = BusinessRules.FIRST_CHARGE_WARNING_DAY;
    const decided = await this.prisma.subscription.findMany({
      where: { status: 'TRIAL', asaasSubscriptionId: { not: null }, trialEndsAt: endingIn(days) },
      select: { professionalId: true, plan: true, billingMethod: true },
    });
    for (const plan of ['STANDARD', 'PLUS'] as const) {
      for (const method of ['CARD', 'PIX'] as const) {
        const ids = decided.filter((s) => s.plan === plan && s.billingMethod === method).map((s) => s.professionalId);
        if (!ids.length) continue;
        const price = this.priceLabel(plan);
        await this.notifications.enqueue(ids, {
          type: 'subscription.first_charge_soon',
          title: `Seu período grátis acaba em ${days} dias`,
          body:
            method === 'CARD'
              ? `A primeira cobrança de ${price} no seu cartão é daqui a ${days} dias. Para cancelar, vá em Perfil > Assinatura.`
              : `Seu primeiro Pix de ${price} vence daqui a ${days} dias. O código aparece ${BusinessRules.PIX_CODE_DAYS_BEFORE} dias antes, em Perfil > Assinatura.`,
        });
      }
    }
    return warned + decided.length;
  }

  /**
   * Daily: who cancelled hears it `ACCESS_END_WARNING_DAYS` before the last day of the month already paid. Only
   * those verified, since the others do not get orders anyway.
   */
  async processAccessEndWarnings(): Promise<number> {
    const cancelled = await this.prisma.subscription.findMany({
      where: { status: 'CANCELLED', accessUntil: { gt: new Date() }, professional: { verifiedAt: { not: null } } },
      select: { professionalId: true, accessUntil: true },
    });
    const days = BusinessRules.ACCESS_END_WARNING_DAYS;
    let warned = 0;
    for (const { professionalId, accessUntil } of cancelled) {
      const lastDay = new Date(accessUntil!.getTime() - 1);
      if (daysUntil(lastDay) !== days) continue;
      const [, month, day] = toAsaasDate(lastDay).split('-');
      await this.notifications.enqueue([professionalId], {
        type: 'subscription.access_ending',
        title: `Sua assinatura acaba em ${days} dias`,
        body: `Você recebe pedidos novos até ${day}/${month}. Para continuar depois, reative em Perfil > Assinatura.`,
      });
      warned += 1;
    }
    return warned;
  }

  /** Monthly price of a plan, or null while the plan has no price set. */
  private priceOf(plan: Plan): number | null {
    const value =
      plan === 'PLUS' ? this.config.get<number>('SUBSCRIPTION_PRICE_PLUS') : this.config.get<number>('SUBSCRIPTION_PRICE_STANDARD', 20);
    return value ? Number(value) : null;
  }

  /** "R$ 25", for messages. */
  priceLabel(plan: Plan): string {
    return `R$ ${this.priceOf(plan) ?? ''}`;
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
