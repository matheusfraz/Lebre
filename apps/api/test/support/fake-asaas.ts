import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  AsaasRejectedError,
  AsaasUnavailableError,
  type AsaasCardInput,
  type AsaasCharge,
  type AsaasCustomerInput,
  type AsaasPixCode,
  type AsaasSubscription,
  type AsaasSubscriptionInput,
} from '../../src/integrations/asaas/asaas.service';

/** Cards the Asaas sandbox declines (https://docs.asaas.com/docs/testando-pagamento-com-cartão-de-crédito). */
export const DECLINED_CARDS = ['5184019740373151', '4916561358240741'];

interface StoredSubscription extends AsaasSubscription {
  externalReference: string;
  value: number;
  customer: string;
}

/**
 * Stands in for Asaas: no network. It keeps the customers and subscriptions it "created" and every
 * subscription request it got, and declines the sandbox's declined cards the way Asaas does (HTTP 400).
 */
@Injectable()
export class FakeAsaasService {
  readonly customers: (AsaasCustomerInput & { id: string })[] = [];
  readonly subscriptions: StoredSubscription[] = [];
  /** Charges, as Asaas creates them: the first one together with the subscription. */
  readonly payments: (AsaasCharge & { subscription: string })[] = [];
  /** Every createSubscription call, card included, to check what reached Asaas. */
  readonly subscriptionRequests: (AsaasSubscriptionInput & AsaasCardInput)[] = [];
  /** Every Pix subscription asked for. */
  readonly pixRequests: AsaasSubscriptionInput[] = [];
  /**
   * The next createSubscription fails with no clear answer: 'before' fails before reaching Asaas,
   * 'after' creates the subscription and then loses the answer (a timeout).
   */
  loseNext: 'before' | 'after' | null = null;
  /** The next createSubscription is refused with these Asaas errors (HTTP 400), whatever the card. */
  rejectNext: { codes: string[]; descriptions: string[] } | null = null;
  /** Delay of createSubscription, to have two requests at once. */
  delayMs = 0;
  private seq = 0;
  /** The test files share one database, where these ids are unique. */
  private readonly run = randomUUID().slice(0, 8);
  private readonly nextId = (kind: string) => `${kind}_${this.run}${++this.seq}`;

  async createCustomer(input: AsaasCustomerInput): Promise<{ id: string }> {
    const customer = { ...input, id: this.nextId('cus') };
    this.customers.push(customer);
    return { id: customer.id };
  }

  async findCustomer(externalReference: string): Promise<{ id: string } | null> {
    return this.customers.find((c) => c.externalReference === externalReference) ?? null;
  }

  async createSubscription(input: AsaasSubscriptionInput & AsaasCardInput): Promise<AsaasSubscription> {
    this.subscriptionRequests.push(input);
    return this.create(input, input.creditCard.number);
  }

  async createPixSubscription(input: AsaasSubscriptionInput): Promise<AsaasSubscription> {
    this.pixRequests.push(input);
    return this.create(input);
  }

  private async create(input: AsaasSubscriptionInput, card?: string): Promise<AsaasSubscription> {
    if (this.delayMs) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    const lose = this.loseNext;
    this.loseNext = null;
    if (lose === 'before') throw new AsaasUnavailableError();
    const reject = this.rejectNext;
    this.rejectNext = null;
    if (reject) throw new AsaasRejectedError(reject.codes, reject.descriptions);
    if (card && DECLINED_CARDS.includes(card)) {
      // What the Asaas sandbox answers for these cards (checked on 12/12/2026).
      throw new AsaasRejectedError(
        ['invalid_action'],
        ['Transação não autorizada. Verifique os dados do cartão de crédito e tente novamente.'],
      );
    }

    const subscription: StoredSubscription = {
      id: this.nextId('sub'),
      status: 'ACTIVE',
      billingType: card ? 'CREDIT_CARD' : 'PIX',
      // Like Asaas: the first charge is created now, and the subscription already points to the one after it.
      nextDueDate: monthAfter(input.nextDueDate),
      externalReference: input.externalReference,
      value: input.value,
      customer: input.customer,
      creditCard: card ? { creditCardNumber: card.slice(-4), creditCardBrand: 'MASTERCARD' } : null,
    };
    this.subscriptions.push(subscription);
    this.charge(subscription.id, input.nextDueDate, input.value);
    if (lose === 'after') throw new AsaasUnavailableError();
    return subscription;
  }

  /** Asaas makes a charge of a subscription. Change its `status` to pay it or let it go overdue. */
  charge(subscription: string, dueDate: string, value = 25) {
    const payment = { id: this.nextId('pay'), subscription, dueDate, value, status: 'PENDING' };
    this.payments.push(payment);
    return payment;
  }

  async listCharges(subscriptionId: string): Promise<AsaasCharge[]> {
    return this.payments.filter((p) => p.subscription === subscriptionId);
  }

  async getPixCode(chargeId: string): Promise<AsaasPixCode> {
    return { encodedImage: 'aW1hZ2U=', payload: `00020101-${chargeId}` };
  }

  async findActiveSubscription(externalReference: string): Promise<AsaasSubscription | null> {
    return this.subscriptions.find((s) => s.externalReference === externalReference && s.status === 'ACTIVE' && !s.deleted) ?? null;
  }

  async nextPendingDueDate(subscriptionId: string): Promise<string | null> {
    return (
      this.payments
        .filter((p) => p.subscription === subscriptionId && p.status === 'PENDING' && !p.deleted)
        .map((p) => p.dueDate)
        .sort()[0] ?? null
    );
  }

  /** Every card put in place of another. */
  readonly cardUpdates: { subscriptionId: string; last4: string }[] = [];

  /** Asaas is still putting the last card in place. */
  cardUpdateRunning = false;

  async updateCard(subscriptionId: string, input: AsaasCardInput): Promise<AsaasSubscription> {
    if (this.cardUpdateRunning) {
      throw new AsaasRejectedError(['invalid_action'], ['Já existe uma atualização de cartão em andamento para esta assinatura.']);
    }
    const lose = this.loseNext;
    this.loseNext = null;
    if (lose === 'before') throw new AsaasUnavailableError();
    if (DECLINED_CARDS.includes(input.creditCard.number)) {
      throw new AsaasRejectedError(['invalid_action'], ['Transação não autorizada. Verifique os dados do cartão de crédito.']);
    }
    const subscription = this.subscriptions.find((s) => s.id === subscriptionId && !s.deleted);
    if (!subscription) throw new AsaasUnavailableError();
    const last4 = input.creditCard.number.slice(-4);
    subscription.creditCard = { creditCardNumber: last4, creditCardBrand: 'MASTERCARD' };
    this.cardUpdates.push({ subscriptionId, last4 });
    if (lose === 'after') throw new AsaasUnavailableError();
    return subscription;
  }

  async updateSubscriptionValue(subscriptionId: string, value: number): Promise<{ id: string }> {
    const subscription = this.subscriptions.find((s) => s.id === subscriptionId);
    if (subscription) subscription.value = value;
    return { id: subscriptionId };
  }

  /** The next call that moves a charge gets no answer. */
  loseMove = false;

  async moveCardCharge(charge: { id: string; value: number }, dueDate: string): Promise<AsaasCharge> {
    if (this.loseMove) {
      this.loseMove = false;
      throw new AsaasUnavailableError();
    }
    const payment = this.payments.find((p) => p.id === charge.id && !p.deleted);
    if (!payment) throw new AsaasUnavailableError();
    payment.dueDate = dueDate;
    return payment;
  }

  async updateNextDueDate(subscriptionId: string, nextDueDate: string): Promise<{ id: string }> {
    const subscription = this.subscriptions.find((s) => s.id === subscriptionId && !s.deleted);
    if (!subscription) throw new AsaasUnavailableError();
    subscription.nextDueDate = nextDueDate;
    return { id: subscriptionId };
  }

  async cancelSubscription(subscriptionId: string): Promise<{ deleted: boolean }> {
    const subscription = this.subscriptions.find((s) => s.id === subscriptionId);
    if (subscription) subscription.deleted = true;
    // As Asaas: the charges not paid go with it.
    for (const p of this.payments) {
      if (p.subscription === subscriptionId && ['PENDING', 'OVERDUE'].includes(p.status)) p.deleted = true;
    }
    return { deleted: true };
  }

  isValidWebhookToken(token: string | undefined): boolean {
    return token === 'test-webhook-token';
  }
}

/** YYYY-MM-DD one month later (dates in these tests are on day 1 or close to it). */
function monthAfter(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month, day));
  return next.toISOString().slice(0, 10);
}
