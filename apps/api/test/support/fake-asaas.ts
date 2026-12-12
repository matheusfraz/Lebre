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
  /** Every createSubscription call, card included, to check what reached Asaas. */
  readonly subscriptionRequests: AsaasSubscriptionInput[] = [];
  /**
   * The next createSubscription fails with no clear answer: 'before' fails before reaching Asaas,
   * 'after' creates the subscription and then loses the answer (a timeout).
   */
  loseNext: 'before' | 'after' | null = null;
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
    if (DECLINED_CARDS.includes(input.creditCard.number)) throw new AsaasRejectedError(['invalid_creditCard']);

    const subscription: StoredSubscription = {
      id: `sub_${++this.seq}`,
      status: 'ACTIVE',
      nextDueDate: input.nextDueDate,
      externalReference: input.externalReference,
      value: input.value,
      customer: input.customer,
      creditCard: { creditCardNumber: input.creditCard.number.slice(-4), creditCardBrand: 'MASTERCARD' },
    };
    this.subscriptions.push(subscription);
    if (lose === 'after') throw new AsaasUnavailableError();
    return subscription;
  }

  async findActiveSubscription(externalReference: string): Promise<AsaasSubscription | null> {
    return this.subscriptions.find((s) => s.externalReference === externalReference && s.status === 'ACTIVE' && !s.deleted) ?? null;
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
