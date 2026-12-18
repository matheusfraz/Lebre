import { Injectable } from '@nestjs/common';
import {
  AsaasRejectedError,
  AsaasUnavailableError,
  type AsaasCustomerInput,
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
  readonly payments: { subscription: string; dueDate: string; status: 'PENDING' }[] = [];
  /** Every createSubscription call, card included, to check what reached Asaas. */
  readonly subscriptionRequests: AsaasSubscriptionInput[] = [];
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

  async createCustomer(input: AsaasCustomerInput): Promise<{ id: string }> {
    const customer = { ...input, id: `cus_${++this.seq}` };
    this.customers.push(customer);
    return { id: customer.id };
  }

  async findCustomer(externalReference: string): Promise<{ id: string } | null> {
    return this.customers.find((c) => c.externalReference === externalReference) ?? null;
  }

  async createSubscription(input: AsaasSubscriptionInput): Promise<AsaasSubscription> {
    this.subscriptionRequests.push(input);
    if (this.delayMs) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    const lose = this.loseNext;
    this.loseNext = null;
    if (lose === 'before') throw new AsaasUnavailableError();
    const reject = this.rejectNext;
    this.rejectNext = null;
    if (reject) throw new AsaasRejectedError(reject.codes, reject.descriptions);
    if (DECLINED_CARDS.includes(input.creditCard.number)) {
      // What the Asaas sandbox answers for these cards (checked on 12/12/2026).
      throw new AsaasRejectedError(
        ['invalid_action'],
        ['Transação não autorizada. Verifique os dados do cartão de crédito e tente novamente.'],
      );
    }

    const subscription: StoredSubscription = {
      id: `sub_${++this.seq}`,
      status: 'ACTIVE',
      // Like Asaas: the first charge is created now, and the subscription already points to the one after it.
      nextDueDate: monthAfter(input.nextDueDate),
      externalReference: input.externalReference,
      value: input.value,
      customer: input.customer,
      creditCard: { creditCardNumber: input.creditCard.number.slice(-4), creditCardBrand: 'MASTERCARD' },
    };
    this.subscriptions.push(subscription);
    this.payments.push({ subscription: subscription.id, dueDate: input.nextDueDate, status: 'PENDING' });
    if (lose === 'after') throw new AsaasUnavailableError();
    return subscription;
  }

  async findActiveSubscription(externalReference: string): Promise<AsaasSubscription | null> {
    return this.subscriptions.find((s) => s.externalReference === externalReference && s.status === 'ACTIVE' && !s.deleted) ?? null;
  }

  async nextPendingDueDate(subscriptionId: string): Promise<string | null> {
    return (
      this.payments
        .filter((p) => p.subscription === subscriptionId && p.status === 'PENDING')
        .map((p) => p.dueDate)
        .sort()[0] ?? null
    );
  }

  async updateSubscriptionValue(subscriptionId: string, value: number): Promise<{ id: string }> {
    const subscription = this.subscriptions.find((s) => s.id === subscriptionId);
    if (subscription) subscription.value = value;
    return { id: subscriptionId };
  }

  async cancelSubscription(subscriptionId: string): Promise<{ deleted: boolean }> {
    const subscription = this.subscriptions.find((s) => s.id === subscriptionId);
    if (subscription) subscription.deleted = true;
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
