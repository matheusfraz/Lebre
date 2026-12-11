import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';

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

  /** A subscription already removed in Asaas (404) counts as cancelled: nothing more will be charged. */
  async cancelSubscription(subscriptionId: string): Promise<{ deleted: boolean }> {
    return (await this.request<{ deleted: boolean }>('DELETE', `/subscriptions/${subscriptionId}`, undefined, { notFoundOk: true })) ?? { deleted: true };
  }

  /** Asaas sends the token configured on the webhook in the `asaas-access-token` header. */
  isValidWebhookToken(token: string | undefined): boolean {
    if (!this.webhookToken || !token) return false;
    // Constant-time comparison of fixed-length digests, so the response time says nothing about the token.
    const digest = (value: string) => createHash('sha256').update(value).digest();
    return timingSafeEqual(digest(token), digest(this.webhookToken));
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T>;
  private async request<T>(method: string, path: string, body: unknown, options: { notFoundOk: true }): Promise<T | null>;
  private async request<T>(method: string, path: string, body?: unknown, options?: { notFoundOk?: boolean }): Promise<T | null> {
    if (!this.apiKey) throw new BadGatewayException('Billing is not configured (ASAAS_API_KEY)');
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { access_token: this.apiKey, 'Content-Type': 'application/json', 'User-Agent': 'lebre-api' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 404 && options?.notFoundOk) return null;
    if (!response.ok) {
      // Only the status and Asaas error codes are logged: the body could echo personal data (CPF, name).
      const codes = await response
        .json()
        .then((body) => ((body as { errors?: { code?: string }[] }).errors ?? []).map((e) => e.code).join(','))
        .catch(() => '');
      this.logger.error(`Asaas ${method} ${path.replace(/\/[a-z]+_\w+/g, '/:id')} failed: ${response.status} ${codes}`);
      throw new BadGatewayException('Billing provider request failed');
    }
    return (await response.json()) as T;
  }
}
