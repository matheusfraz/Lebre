import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AsaasCustomerInput {
  name: string;
  cpfCnpj: string;
  mobilePhone?: string;
  email?: string;
  externalReference: string;
}

export interface AsaasSubscriptionInput {
  customer: string;
  value: number;
  nextDueDate: string; // YYYY-MM-DD
  description: string;
  creditCardToken: string;
  remoteIp: string;
  externalReference: string;
}

/**
 * Thin client for the Asaas API (https://docs.asaas.com). Card data never reaches Lebre:
 * the app tokenizes the card with Asaas and the API only receives the token.
 */
@Injectable()
export class AsaasService {
  private readonly logger = new Logger(AsaasService.name);
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly webhookToken?: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<string>('ASAAS_API_URL').replace(/\/$/, '');
    this.apiKey = config.get<string>('ASAAS_API_KEY');
    this.webhookToken = config.get<string>('ASAAS_WEBHOOK_TOKEN');
  }

  createCustomer(input: AsaasCustomerInput): Promise<{ id: string }> {
    return this.request('POST', '/customers', input);
  }

  createSubscription(input: AsaasSubscriptionInput): Promise<{ id: string; nextDueDate: string }> {
    return this.request('POST', '/subscriptions', {
      ...input,
      billingType: 'CREDIT_CARD',
      cycle: 'MONTHLY',
    });
  }

  updateSubscriptionValue(subscriptionId: string, value: number): Promise<{ id: string }> {
    return this.request('PUT', `/subscriptions/${subscriptionId}`, { value, updatePendingPayments: true });
  }

  cancelSubscription(subscriptionId: string): Promise<{ deleted: boolean }> {
    return this.request('DELETE', `/subscriptions/${subscriptionId}`);
  }

  /** Asaas sends the token configured on the webhook in the `asaas-access-token` header. */
  isValidWebhookToken(token: string | undefined): boolean {
    return !!this.webhookToken && token === this.webhookToken;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.apiKey) throw new BadGatewayException('Billing is not configured (ASAAS_API_KEY)');
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { access_token: this.apiKey, 'Content-Type': 'application/json', 'User-Agent': 'lebre-api' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      this.logger.error(`Asaas ${method} ${path} failed: ${response.status} ${await response.text()}`);
      throw new BadGatewayException('Billing provider request failed');
    }
    return (await response.json()) as T;
  }
}
