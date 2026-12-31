import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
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
  type AsaasCardInput,
  type AsaasCustomerInput,
  type AsaasSubscription,
  type AsaasSubscriptionInput,
} from '../../integrations/asaas/asaas.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CapacityService } from '../professionals/capacity.service';
import { ProfessionalsService } from '../professionals/professionals.service';
import { isValidCpf } from '../professionals/cpf';
import {
  accessEndOf,
  billingPeriodOf,
  endedState,
  firstChargeOf,
  heldState,
  holdDateFrom,
  releasedCharge,
  startedState,
  type BillingPeriod,
} from './billing-period';
import { endBilling } from './end-billing';
import { addressNumberOf, expiresBefore } from './card';
import { ChargesService, monthAfter } from './charges.service';
import { ActivateSubscriptionDto } from './dto/activate-subscription.dto';
import { ChoosePixDto } from './dto/choose-pix.dto';
import { daysUntil, pixDueOf } from './pix-window';
import { StorePurchasesService } from './store-purchases.service';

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
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly asaas: AsaasService,
    private readonly professionals: ProfessionalsService,
    private readonly notifications: NotificationsService,
    private readonly capacity: CapacityService,
    private readonly charges: ChargesService,
    private readonly config: ConfigService,
    private readonly stores: StorePurchasesService,
  ) {}

  /** The subscription row, for the operations below. */
  private async find(professionalId: string) {
    const subscription = await this.prisma.subscription.findUnique({ where: { professionalId } });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return subscription;
  }

  /** What the app shows: status, dates, the way to pay (the card's brand and last digits only, or the next Pix) and whether the CPF is still needed. */
  async getMine(pro: { id: string; email?: string | null }) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { professionalId: pro.id },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 12 }, purchases: true },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    const cpfOnFile = (await this.professionals.getCpf(pro.id)) !== null;
    return {
      id: subscription.id,
      plan: subscription.plan,
      status: subscription.status,
      trialEndsAt: subscription.trialEndsAt,
      // Waiting for the verification: the far day it sits on in Asaas means nothing to the person.
      nextChargeAt: subscription.chargeOnHold ? null : subscription.nextChargeAt,
      chargeOnHold: subscription.chargeOnHold,
      overdueSince: subscription.overdueSince,
      accessUntil: subscription.accessUntil,
      price: this.priceOf(subscription.plan),
      // Only the ones with a price: the others cannot be chosen yet.
      plans: (['STANDARD', 'PLUS'] as const).filter((plan) => this.priceOf(plan) !== null),
      methods: this.methods(),
      billingMethod: subscription.billingMethod,
      pix: pixDueOf(subscription),
      card: subscription.billingMethod === 'CARD' ? { brand: subscription.cardBrand, last4: subscription.cardLast4 } : null,
      cpfOnFile,
      store: this.stores.forApp(subscription, pro.email),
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
   * Before the identity is verified nothing is charged at all: the first charge waits for the approval, whatever the
   * day (`processHeldCharges`).
   * Who pays by Pix changes to the card here: the Pix subscription ends and the card is first charged when the
   * time already paid runs out. With `replace`, the card registered gives way to this one. The card is sent to Asaas in this request only: it is never saved, logged or returned.
   */
  async activate(pro: AuthUser, dto: ActivateSubscriptionDto, ip: string) {
    this.assertMethodOffered('CARD');
    const subscription = await this.current(pro, 'CARD', dto.replace);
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

    const card: AsaasCardInput = {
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
    };
    const typedLast4 = dto.number.slice(-4);
    // Up to date: only the card changes, keeping the days already set. Late: started again below, which charges this
    // card today, since Asaas does not try the month that failed again.
    if (subscription.asaasSubscriptionId && subscription.billingMethod === 'CARD' && subscription.status !== 'OVERDUE') {
      return this.replaceCard(pro, { ...subscription, asaasSubscriptionId: subscription.asaasSubscriptionId }, card, typedLast4);
    }
    return this.start(pro, subscription, 'CARD', {
      customer: { name: user.name || dto.holderName, cpfCnpj: cpf, mobilePhone, email, externalReference: pro.id },
      create: (common) => this.asaas.createSubscription({ ...common, ...card }),
      typedLast4,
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

  /** The ways to pay through Asaas offered in the app now (SUBSCRIPTION_METHODS): none, normally. */
  private methods(): BillingMethod[] {
    const offered = this.config.get<string>('SUBSCRIPTION_METHODS', '').split(',');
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
    if (await this.stores.renews(pro.id)) throw managedByStore();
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
    // Late with an earlier month, but this month's charge may be on its way too.
    if (fresh.billingMethod === 'CARD' && fresh.status === 'OVERDUE') {
      const pending = await this.prisma.payment.findFirst({
        where: { subscriptionId: fresh.id, asaasSubscriptionId: fresh.asaasSubscriptionId, status: 'PENDING' },
        orderBy: { dueDate: 'asc' },
      });
      if (pending?.dueDate && daysUntil(pending.dueDate) <= 0) {
        throw new ConflictException({ message: 'The card is being charged today', code: 'charge_in_progress' });
      }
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
   * - A card of someone not verified yet has its first charge on a far day, so nothing is charged by mistake even if
   *   this API is down; `processHeldCharges` brings it back.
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
    if (!(await this.claim(subscription))) {
      const now = await this.find(pro.id);
      throw new ConflictException(
        now.asaasSubscriptionId && now.billingMethod === method && now.asaasSubscriptionId !== subscription.asaasSubscriptionId
          ? { message: 'Subscription is already active', code: 'already_active' }
          : { message: 'Card registration already in progress', code: 'activation_in_progress' },
      );
    }

    const period = billingPeriodOf(subscription);
    // Read after the claim. Approved right after it: the minute job sees the row on hold and releases it.
    const { verifiedAt } = await this.prisma.professionalProfile.findUniqueOrThrow({
      where: { userId: pro.id },
      select: { verifiedAt: true },
    });
    const hold = method === 'CARD' && !verifiedAt;
    const firstCharge = hold ? holdDateFrom(firstChargeOf(period)) : firstChargeOf(period);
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

      await this.saveStarted(subscription.id, method, period, {
        created,
        reused: !!earlier,
        hold,
        firstCharge,
        typedLast4: choice.typedLast4,
      });
      releaseClaim = false;
      return this.getMine(pro);
    } catch (error) {
      // Unknown outcome: keep the claim until it expires, so no retry runs alongside a request still in flight.
      if (error instanceof AsaasUnavailableError) releaseClaim = false;
      throw billingError(error, method);
    } finally {
      if (releaseClaim) {
        await this.prisma.subscription.update({ where: { id: subscription.id }, data: { activationStartedAt: null } });
      }
    }
  }

  /** Takes the row for one conversation with Asaas at a time. False when another one is under way, or the row has changed. */
  private async claim(subscription: Pick<SubscriptionRow, 'id' | 'asaasSubscriptionId'>): Promise<boolean> {
    const { count } = await this.prisma.subscription.updateMany({
      where: {
        id: subscription.id,
        asaasSubscriptionId: subscription.asaasSubscriptionId,
        OR: [{ activationStartedAt: null }, { activationStartedAt: { lt: new Date(Date.now() - ACTIVATION_CLAIM_MS) } }],
      },
      data: { activationStartedAt: new Date() },
    });
    return count > 0;
  }

  /** Writes the subscription Asaas now has on the row: just created, or `reused` from an attempt whose answer was lost. */
  private async saveStarted(
    id: string,
    method: BillingMethod,
    period: BillingPeriod,
    from: { created: AsaasSubscription; reused: boolean; hold: boolean; firstCharge: Date; typedLast4?: string },
  ): Promise<void> {
    const { created, reused, hold } = from;
    const wanted = toAsaasDate(from.firstCharge);
    // Not `created.nextDueDate`: Asaas creates the first charge with the subscription and that field already
    // points to the month after it. A new subscription is first charged on the date sent; one reused from an
    // earlier attempt, on its pending charge.
    const firstDue = (reused && (await this.asaas.nextPendingDueDate(created.id))) || wanted;
    // The one reused may have been created on hold, before the approval that came in between.
    const onHold = hold || (method === 'CARD' && reused && firstDue > wanted);
    await this.prisma.subscription.update({
      where: { id },
      data: {
        ...(onHold ? heldState(period) : startedState(method, period)),
        asaasSubscriptionId: created.id,
        billingMethod: method,
        chargeOnHold: onHold,
        nextChargeAt: fromAsaasDate(firstDue),
        cardBrand: created.creditCard?.creditCardBrand ?? null,
        cardLast4: (created.creditCard?.creditCardNumber ?? (reused ? null : from.typedLast4))?.slice(-4) ?? null,
        activationStartedAt: null,
      },
    });
  }

  /**
   * Another card on the same Asaas subscription: nothing is charged now, the days stay as they are, and a declined card
   * leaves the one before working.
   */
  private async replaceCard(
    pro: AuthUser,
    subscription: SubscriptionRow & { asaasSubscriptionId: string },
    card: AsaasCardInput,
    typedLast4: string,
  ) {
    if (!(await this.claim(subscription))) {
      throw new ConflictException({ message: 'Card registration already in progress', code: 'activation_in_progress' });
    }
    try {
      const { creditCard } = await this.asaas.updateCard(subscription.asaasSubscriptionId, card);
      await this.prisma.subscription.updateMany({
        where: { id: subscription.id, asaasSubscriptionId: subscription.asaasSubscriptionId },
        data: {
          cardBrand: creditCard?.creditCardBrand ?? null,
          cardLast4: (creditCard?.creditCardNumber ?? typedLast4).slice(-4),
          activationStartedAt: null,
        },
      });
    } catch (error) {
      // No clear answer: `processLostActivations` reads from Asaas which card is there.
      if (!(error instanceof AsaasUnavailableError)) {
        await this.prisma.subscription.update({ where: { id: subscription.id }, data: { activationStartedAt: null } });
      }
      throw billingError(error, 'CARD');
    }
    return this.getMine(pro);
  }

  /**
   * Every minute: the registrations whose answer from Asaas never came (`activationStartedAt` was left on the row). The
   * subscription Asaas did create goes on the row, as the person was told to expect; otherwise it would charge a card the
   * app does not show, and could not be cancelled. Asaas down: tried again once the claim expires.
   */
  async processLostActivations(): Promise<number> {
    const stuck = await this.prisma.subscription.findMany({
      where: { activationStartedAt: { lt: new Date(Date.now() - ACTIVATION_CLAIM_MS) } },
      include: { professional: { select: { verifiedAt: true } } },
      take: 50,
    });
    let settled = 0;
    for (const { professional, ...row } of stuck) {
      try {
        if (!(await this.claim(row))) continue;
        await this.settleActivation(row, !!professional.verifiedAt);
        settled += 1;
      } catch (error) {
        this.logger.error(`Registration of subscription ${row.id} not settled: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return settled;
  }

  private async settleActivation(row: SubscriptionRow, verified: boolean): Promise<void> {
    const period = billingPeriodOf(row);
    // Without a customer nothing was ever created there.
    const found = row.asaasCustomerId ? await this.asaas.findActiveSubscription(row.id) : null;
    if (!found) {
      // Also when the one before was being ended and Asaas did it without answering.
      await this.prisma.subscription.update({
        where: { id: row.id },
        data: { ...(row.asaasSubscriptionId ? endedState(period) : {}), activationStartedAt: null },
      });
      return;
    }
    if (found.id === row.asaasSubscriptionId) {
      const { creditCard } = found;
      await this.prisma.subscription.update({
        where: { id: row.id },
        data: {
          activationStartedAt: null,
          ...(creditCard?.creditCardNumber
            ? { cardBrand: creditCard.creditCardBrand ?? null, cardLast4: creditCard.creditCardNumber.slice(-4) }
            : {}),
        },
      });
      return;
    }
    const method: BillingMethod = found.billingType === 'PIX' ? 'PIX' : 'CARD';
    const hold = method === 'CARD' && !verified;
    const firstCharge = hold ? holdDateFrom(firstChargeOf(period)) : firstChargeOf(period);
    await this.saveStarted(row.id, method, period, { created: found, reused: true, hold, firstCharge });
    // It may already have been charged.
    await this.charges.refresh({ id: row.id, asaasSubscriptionId: found.id });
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
    // The stores sell the current plan only.
    if (subscription.status === 'PREPAID') throw managedByStore();
    // Cancelled with paid days left: another plan would come with nothing paying for it.
    if (subscription.status === 'CANCELLED' && subscription.accessUntil && subscription.accessUntil > new Date()) {
      throw new ConflictException({ message: 'Reative a assinatura antes de trocar de plano.', code: 'subscription_cancelled' });
    }
    const value = this.price(plan);
    if (subscription.asaasSubscriptionId) await this.asaas.updateSubscriptionValue(subscription.asaasSubscriptionId, value);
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
  async cancel(pro: { id: string; email?: string | null }) {
    let subscription = await this.find(pro.id);
    if (!subscription.asaasSubscriptionId) {
      // Only the person can cancel what a store renews, in the store; 30 days bought once have nothing to cancel.
      if (await this.stores.renews(pro.id)) throw managedByStore();
      if (subscription.status === 'PREPAID') return this.getMine(pro);
    }
    if (subscription.asaasSubscriptionId) {
      // A payment made a moment ago counts before anything is taken away.
      await this.charges.refresh(subscription);
      subscription = await this.find(pro.id);
    }
    await endBilling(this.asaas, subscription);
    const now = new Date();
    const noCard = {
      asaasSubscriptionId: null,
      billingMethod: null,
      chargeOnHold: false,
      nextChargeAt: null,
      cardBrand: null,
      cardLast4: null,
      activationStartedAt: null,
    };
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
    // Days also paid in a store still count.
    await this.stores.sync(subscription.id);
    return this.getMine(pro);
  }

  /**
   * Every minute: the cards registered before the identity was verified. Once verified, the first charge is brought to
   * the day the free period ends or, when it is over, to tomorrow; still not verified, it is pushed ahead before its
   * far day comes near. One that fails stays on hold, uncharged, and is tried again in the next minute.
   */
  async processHeldCharges(): Promise<number> {
    const near = new Date(Date.now() + BusinessRules.CHARGE_HOLD_RENEW_DAYS * 24 * 3600_000);
    const held = await this.prisma.subscription.findMany({
      where: {
        chargeOnHold: true,
        asaasSubscriptionId: { not: null },
        activationStartedAt: null,
        OR: [{ professional: { verifiedAt: { not: null } } }, { nextChargeAt: { lt: near } }],
      },
      include: { professional: { select: { verifiedAt: true } } },
      take: 50,
    });
    let moved = 0;
    for (const row of held) {
      try {
        await this.moveHeldCharge({ ...row, asaasSubscriptionId: row.asaasSubscriptionId! }, !!row.professional.verifiedAt);
        moved += 1;
      } catch (error) {
        this.logger.error(`Held charge of subscription ${row.id} not moved: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return moved;
  }

  private async moveHeldCharge(row: SubscriptionRow & { asaasSubscriptionId: string }, verified: boolean) {
    const due = fromAsaasDate(toAsaasDate(verified ? releasedCharge(row.trialEndsAt) : holdDateFrom(new Date())))!;
    const charge = (await this.asaas.listCharges(row.asaasSubscriptionId)).find((c) => !c.deleted && c.status === 'PENDING');
    if (!charge) throw new Error('no pending charge in Asaas');
    // The charge last: until it moves, nothing is charged, and everything is done again in the next minute.
    await this.asaas.updateNextDueDate(row.asaasSubscriptionId, toAsaasDate(monthAfter(due)));
    await this.asaas.moveCardCharge(charge, toAsaasDate(due));

    await this.prisma.$transaction(async (tx) => {
      // Cancelled or changed to Pix meanwhile: that already ended the charge in Asaas.
      const { count } = await tx.subscription.updateMany({
        where: { id: row.id, asaasSubscriptionId: row.asaasSubscriptionId, chargeOnHold: true },
        data: {
          nextChargeAt: due,
          // As a card registered with no free days left: it works from now on, and the charge is on its way.
          ...(verified ? { chargeOnHold: false, ...(row.trialEndsAt > new Date() ? {} : { status: 'ACTIVE' as const }) } : {}),
        },
      });
      if (count) await this.charges.moved(tx, row, charge, toAsaasDate(due));
    });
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
      // One day before midnight is the last free day itself.
      const when = days === 1 ? 'hoje' : `em ${days} dias`;
      await this.notifications.enqueueOncePerDay(
        undecided.map((s) => s.professionalId),
        {
          type: 'subscription.trial_ending',
          title: `Seu período grátis acaba ${when}`,
          body: 'Nada é cobrado sozinho. Para continuar recebendo pedidos depois, veja as opções em Perfil > Assinatura.',
        },
      );
      warned += undecided.length;
    }

    const days = BusinessRules.FIRST_CHARGE_WARNING_DAY;
    const decided = await this.prisma.subscription.findMany({
      where: { status: 'TRIAL', asaasSubscriptionId: { not: null }, chargeOnHold: false, trialEndsAt: endingIn(days) },
      select: { professionalId: true, plan: true, billingMethod: true },
    });
    for (const plan of ['STANDARD', 'PLUS'] as const) {
      for (const method of ['CARD', 'PIX'] as const) {
        const ids = decided.filter((s) => s.plan === plan && s.billingMethod === method).map((s) => s.professionalId);
        if (!ids.length) continue;
        const price = this.priceLabel(plan);
        await this.notifications.enqueueOncePerDay(ids, {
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
   * Daily: who cancelled, or bought 30 days, hears it `ACCESS_END_WARNING_DAYS` before the last day already paid. Only
   * those verified, since the others do not get orders anyway.
   */
  async processAccessEndWarnings(): Promise<number> {
    const cancelled = await this.prisma.subscription.findMany({
      where: {
        status: { in: ['CANCELLED', 'PREPAID'] },
        nextChargeAt: null,
        accessUntil: { gt: new Date() },
        professional: { verifiedAt: { not: null } },
      },
      select: { professionalId: true, accessUntil: true, status: true },
    });
    const days = BusinessRules.ACCESS_END_WARNING_DAYS;
    let warned = 0;
    for (const { professionalId, accessUntil, status } of cancelled) {
      const lastDay = new Date(accessUntil!.getTime() - 1);
      if (daysUntil(lastDay) !== days) continue;
      const [, month, day] = toAsaasDate(lastDay).split('-');
      await this.notifications.enqueueOncePerDay([professionalId], {
        type: 'subscription.access_ending',
        title: `Sua assinatura acaba em ${days} dias`,
        body: `Você recebe pedidos novos até ${day}/${month}. ${status === 'PREPAID' ? 'Para continuar, assine de novo' : 'Para continuar depois, reative'} em Perfil > Assinatura.`,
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
    if (!value) throw new BadRequestException({ message: 'Este plano ainda não está disponível.', code: 'plan_unavailable' });
    return value;
  }
}

function managedByStore() {
  return new ConflictException({ message: 'This subscription is managed in the App Store or Google Play', code: 'managed_by_store' });
}

/** What the app hears when Asaas refused, or gave no clear answer. */
function billingError(error: unknown, method: BillingMethod): unknown {
  if (error instanceof AsaasUnavailableError)
    return new ServiceUnavailableException({ message: 'Could not confirm with the billing provider', code: 'billing_unavailable' });
  if (error instanceof AsaasRejectedError && isCardUpdateRunning(error))
    return new ConflictException({ message: 'The last card is still being put in place', code: 'card_update_in_progress' });
  if (error instanceof AsaasRejectedError)
    return new UnprocessableEntityException(
      method === 'CARD' && isCardDecline(error)
        ? { message: 'The card was declined', code: 'card_declined' }
        : { message: 'The billing provider refused the data', code: 'billing_rejected' },
    );
  return error;
}

/**
 * Whether Asaas refused because of the card. The sandbox answers a declined card with the generic code
 * `invalid_action` and "Transação não autorizada..." (checked on 12/12/2026), so the description counts too.
 */
function isCardDecline(error: AsaasRejectedError): boolean {
  return error.codes.includes('invalid_creditCard') || error.descriptions.some((d) => /n[aã]o autorizad/i.test(d));
}

/**
 * Two card changes in a row: Asaas takes some seconds to pass the first one on to the charges, and refuses the second
 * meanwhile, also with `invalid_action` ("Já existe uma atualização de cartão em andamento...", sandbox, 30/12/2026).
 */
function isCardUpdateRunning(error: AsaasRejectedError): boolean {
  return error.descriptions.some((d) => /atualiza[cç][aã]o de cart[aã]o em andamento/i.test(d));
}
