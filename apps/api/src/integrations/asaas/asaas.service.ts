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

/** Card data as typed in the app. It goes to Asaas in the request and is never stored or logged by Lebre. */
export interface AsaasCreditCard {
  holderName: string;
  number: string;
  /** Two digits, "01" to "12". */
  expiryMonth: string;
  /** Four digits. */
  expiryYear: string;
  ccv: string;
}

/** The card holder, for the card company's anti-fraud check. */
export interface AsaasCardHolder {
  name: string;
  email: string;
  cpfCnpj: string;
  postalCode: string;
  addressNumber: string;
  mobilePhone: string;
}

export interface AsaasSubscriptionInput {
  customer: string;
  value: number;
  nextDueDate: string; // YYYY-MM-DD
  description: string;
  externalReference: string;
}

/** What the card subscription needs besides the common fields. */
export interface AsaasCardInput {
  creditCard: AsaasCreditCard;
  creditCardHolderInfo: AsaasCardHolder;
  /** IP of the person's phone, not of the API server. */
  remoteIp: string;
}

export type AsaasBillingType = 'CREDIT_CARD' | 'PIX';

/** A charge of a subscription, as Asaas lists it. Dates are YYYY-MM-DD. */
export interface AsaasCharge {
  id: string;
  status: string;
  value: number;
  dueDate: string;
  paymentDate?: string | null;
  confirmedDate?: string | null;
  deleted?: boolean;
}

/** The Pix of a charge: the QR code as a base64 PNG and the "copia e cola" text. */
export interface AsaasPixCode {
  encodedImage: string;
  payload: string;
  expirationDate?: string;
}

export interface AsaasSubscription {
  id: string;
  status: string;
  nextDueDate: string;
  billingType?: string;
  deleted?: boolean;
  /** Last digits and brand only; Asaas never returns the card number. */
  creditCard?: { creditCardNumber?: string; creditCardBrand?: string } | null;
}

/**
 * Asaas answered and refused the request (HTTP 400 or 422): nothing was created or charged, so the person
 * can fix the data and try again. `codes` are Asaas error codes, such as `invalid_creditCard`.
 */
export class AsaasRejectedError extends BadGatewayException {
  constructor(
    readonly codes: string[],
    /** Asaas's own explanation of each error, in Portuguese (used to tell a declined card apart). */
    readonly descriptions: string[] = [],
  ) {
    super('Billing provider refused the request');
  }
}

/**
 * No clear answer from Asaas (timeout, network failure, server error). The request may or may not
 * have gone through: check with Asaas before sending it again.
 */
export class AsaasUnavailableError extends BadGatewayException {
  constructor() {
    super('Billing provider request failed');
  }
}

/** Asaas recommends waiting at least 60 s for card operations before giving up. */
const REQUEST_TIMEOUT_MS = 75_000;

/**
 * Thin client for the Asaas API (https://docs.asaas.com). Card data passes through in the request
 * that creates the subscription and is never stored, logged or returned by Lebre.
 */
@Injectable()
export class AsaasService {
  private readonly logger = new Logger(AsaasService.name);
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly webhookToken?: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<string>('ASAAS_API_URL').replace(/\/$/, '');
    this.apiKey = config.get<string>('ASAAS_API_KEY')?.trim() || undefined;
    this.webhookToken = config.get<string>('ASAAS_WEBHOOK_TOKEN')?.trim() || undefined;
  }

  /** Asaas's own SMS, e-mail and WhatsApp notices are paid and off: the app already warns about each charge. */
  createCustomer(input: AsaasCustomerInput): Promise<{ id: string }> {
    return this.request('POST', '/customers', { ...input, notificationDisabled: true });
  }

  /** A customer created before for this reference (e.g. by a request whose answer was lost), if any. */
  async findCustomer(externalReference: string): Promise<{ id: string } | null> {
    const page = await this.request<{ data: { id: string; deleted?: boolean }[] }>(
      'GET',
      `/customers?externalReference=${encodeURIComponent(externalReference)}&limit=10`,
    );
    return page.data.find((c) => !c.deleted) ?? null;
  }

  /**
   * Creates the monthly card subscription. Asaas validates the card right away and refuses the request
   * (AsaasRejectedError) if the card is declined; the first charge happens on `nextDueDate`.
   */
  createSubscription(input: AsaasSubscriptionInput & AsaasCardInput): Promise<AsaasSubscription> {
    return this.request('POST', '/subscriptions', { ...input, billingType: 'CREDIT_CARD', cycle: 'MONTHLY' });
  }

  /** Creates the monthly Pix subscription: Asaas makes one charge a month and the person pays each one. */
  createPixSubscription(input: AsaasSubscriptionInput): Promise<AsaasSubscription> {
    return this.request('POST', '/subscriptions', { ...input, billingType: 'PIX', cycle: 'MONTHLY' });
  }

  /** The charges of a subscription, paid or not (one a month: a page holds over 8 years). */
  async listCharges(subscriptionId: string): Promise<AsaasCharge[]> {
    return (await this.request<{ data: AsaasCharge[] }>('GET', `/subscriptions/${subscriptionId}/payments?limit=100`)).data;
  }

  /** The Pix code of a charge. */
  getPixCode(chargeId: string): Promise<AsaasPixCode> {
    return this.request('GET', `/payments/${chargeId}/pixQrCode`);
  }

  /**
   * The live subscription created before for this reference, if any. Used before creating one, so a request
   * whose answer was lost (timeout) is never repeated into a second subscription.
   */
  async findActiveSubscription(externalReference: string): Promise<AsaasSubscription | null> {
    const page = await this.request<{ data: AsaasSubscription[] }>(
      'GET',
      `/subscriptions?externalReference=${encodeURIComponent(externalReference)}&limit=10`,
    );
    return page.data.find((s) => !s.deleted && s.status === 'ACTIVE') ?? null;
  }

  /**
   * Due date (YYYY-MM-DD) of the subscription's next unpaid charge, or null if it has none. Asaas creates the
   * first charge together with the subscription, and the subscription's own `nextDueDate` then already points
   * to the charge after it, so the next charge comes from the charges themselves.
   */
  async nextPendingDueDate(subscriptionId: string): Promise<string | null> {
    const page = await this.request<{ data: { dueDate: string; deleted?: boolean }[] }>(
      'GET',
      `/subscriptions/${subscriptionId}/payments?status=PENDING&limit=20`,
    );
    const dates = page.data
      .filter((p) => !p.deleted)
      .map((p) => p.dueDate)
      .sort();
    return dates[0] ?? null;
  }

  /**
   * Puts another card on a subscription, without charging now: the charges not made yet go to the new card. Asaas checks
   * it first, and a refused one (AsaasRejectedError) leaves the card before in place.
   */
  updateCard(subscriptionId: string, card: AsaasCardInput): Promise<AsaasSubscription> {
    return this.request('PUT', `/subscriptions/${subscriptionId}/creditCard`, card);
  }

  updateSubscriptionValue(subscriptionId: string, value: number): Promise<{ id: string }> {
    return this.request('PUT', `/subscriptions/${subscriptionId}`, { value, updatePendingPayments: true });
  }

  /** Moves a card charge not made yet to another day (YYYY-MM-DD). The card stays with it. */
  moveCardCharge(charge: Pick<AsaasCharge, 'id' | 'value'>, dueDate: string): Promise<AsaasCharge> {
    return this.request('PUT', `/payments/${charge.id}`, { billingType: 'CREDIT_CARD', value: charge.value, dueDate });
  }

  /** The day of the next charge Asaas has not created yet. The ones already created keep theirs (`moveCardCharge`). */
  updateNextDueDate(subscriptionId: string, nextDueDate: string): Promise<{ id: string }> {
    return this.request('PUT', `/subscriptions/${subscriptionId}`, { nextDueDate });
  }

  /** A subscription already removed in Asaas (404) counts as cancelled: nothing more will be charged. */
  async cancelSubscription(subscriptionId: string): Promise<{ deleted: boolean }> {
    return (
      (await this.request<{ deleted: boolean }>('DELETE', `/subscriptions/${subscriptionId}`, undefined, { notFoundOk: true })) ?? {
        deleted: true,
      }
    );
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
    // Only the method and the path without ids or query are ever logged: the body and the query can hold
    // card data or personal data (CPF, name).
    const route = `${method} ${path.split('?')[0].replace(/\/[a-z]+_\w+/g, '/:id')}`;

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { access_token: this.apiKey, 'Content-Type': 'application/json', 'User-Agent': 'lebre-api' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      // Timeout or network failure: the request may have reached Asaas.
      this.logger.error(`Asaas ${route} got no answer: ${(error as Error).name}`);
      throw new AsaasUnavailableError();
    }

    if (response.status === 404 && options?.notFoundOk) return null;
    if (!response.ok) {
      const errors = await response
        .json()
        .then((json) => (json as { errors?: { code?: unknown; description?: unknown }[] }).errors ?? [])
        .catch(() => []);
      const codes = errors.map((e) => String(e.code ?? '')).filter(Boolean);
      const descriptions = errors.map((e) => String(e.description ?? '')).filter(Boolean);
      // The description is Asaas's sentence about the error; long digit runs are masked in case one ever echoes data.
      const said = descriptions.map((d) => d.replace(/\d[\d.\-/ ]{5,}\d/g, '***').slice(0, 200)).join(' | ');
      this.logger.error(`Asaas ${route} failed: ${response.status} ${codes.join(',')}${said ? ` (${said})` : ''}`);
      if (response.status === 400 || response.status === 422) throw new AsaasRejectedError(codes, descriptions);
      throw new AsaasUnavailableError();
    }
    try {
      return (await response.json()) as T;
    } catch {
      // A 2xx whose body was cut off: the request went through, but its result is unknown.
      this.logger.error(`Asaas ${route} answered without a readable body`);
      throw new AsaasUnavailableError();
    }
  }
}
