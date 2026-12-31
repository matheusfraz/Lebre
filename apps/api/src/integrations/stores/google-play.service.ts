import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT, type JWTVerifyGetKey } from 'jose';
import type { StorePurchaseStatus } from '../../generated/prisma/enums.js';
import {
  productOf,
  STORE_PRODUCT_IDS,
  StoreUnavailableError,
  type StoreNotification,
  type StorePurchaseState,
  type StoreRef,
} from './store.types';

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 15_000;

/** purchases.subscriptionsv2, only what is used. */
interface SubscriptionPurchase {
  subscriptionState?: string;
  startTime?: string;
  linkedPurchaseToken?: string;
  acknowledgementState?: string;
  testPurchase?: object;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: {
    productId?: string;
    expiryTime?: string;
    latestSuccessfulOrderId?: string;
    autoRenewingPlan?: { autoRenewEnabled?: boolean; recurringPrice?: { units?: string; nanos?: number } };
  }[];
}

/** purchases.productsv2, only what is used. */
interface ProductPurchase {
  orderId?: string;
  purchaseCompletionTime?: string;
  obfuscatedExternalAccountId?: string;
  testPurchaseContext?: object;
  purchaseStateContext?: { purchaseState?: string };
  productLineItem?: {
    productId?: string;
    productOfferDetails?: { quantity?: number; refundableQuantity?: number; consumptionState?: string };
  }[];
}

/** Real-time developer notification, inside a Pub/Sub message. */
interface DeveloperNotification {
  packageName?: string;
  subscriptionNotification?: { notificationType?: number; purchaseToken?: string };
  oneTimeProductNotification?: { notificationType?: number; purchaseToken?: string };
  voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string; productType?: number };
}

const STATUS: Record<string, StorePurchaseStatus> = {
  SUBSCRIPTION_STATE_PENDING: 'PENDING',
  SUBSCRIPTION_STATE_ACTIVE: 'PAID',
  // Cancelled: still paid until it expires.
  SUBSCRIPTION_STATE_CANCELED: 'PAID',
  SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'OVERDUE',
  SUBSCRIPTION_STATE_ON_HOLD: 'OVERDUE',
  SUBSCRIPTION_STATE_PAUSED: 'ENDED',
  SUBSCRIPTION_STATE_EXPIRED: 'ENDED',
  SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'ENDED',
};

const date = (value?: string) => (value ? new Date(value) : null);

/**
 * Google Play: asks the Play Developer API for the state of a purchase, tells it that a purchase was delivered, and
 * reads its real-time notifications (Pub/Sub). No business rules: those are in modules/subscriptions/store-purchases.service.ts.
 *
 * A purchase is known by its token. What the phone or a notification says is only used to know which one to ask about.
 */
@Injectable()
export class GooglePlayService {
  private readonly logger = new Logger(GooglePlayService.name);
  private readonly packageName: string;
  private readonly acceptTests: boolean;
  private readonly account?: { email: string; privateKey: string };
  private readonly push?: { email: string; audience: string };
  private accessToken?: { value: string; expiresAt: number };
  /** Google's public keys, which sign the Pub/Sub calls. */
  protected googleKeys: JWTVerifyGetKey = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

  constructor(config: ConfigService) {
    this.packageName = config.get<string>('GOOGLE_PLAY_PACKAGE', 'com.lebre.app');
    this.acceptTests = config.get<string>('STORE_TEST_PURCHASES', 'true') !== 'false';
    const email = config.get<string>('GOOGLE_PLAY_CLIENT_EMAIL');
    // In a .env the key is one line with literal "\n" between its lines.
    const privateKey = config.get<string>('GOOGLE_PLAY_PRIVATE_KEY')?.replace(/\\n/g, '\n');
    if (email && privateKey) this.account = { email, privateKey };
    const pushEmail = config.get<string>('GOOGLE_PLAY_PUSH_EMAIL');
    const audience = config.get<string>('GOOGLE_PLAY_PUSH_AUDIENCE');
    if (pushEmail && audience) this.push = { email: pushEmail, audience };
  }

  /** Purchases can be made and confirmed: the service account is here. */
  get configured(): boolean {
    return !!this.account;
  }

  /** The purchase as Google reports it now, or null when it is not one of this app, for this product. */
  async fetch(ref: StoreRef): Promise<StorePurchaseState | null> {
    const state = ref.product === 'MONTHLY' ? await this.fetchMonthly(ref) : await this.fetchThirtyDays(ref);
    return state?.test && !this.acceptTests ? null : state;
  }

  private async fetchMonthly(ref: StoreRef): Promise<StorePurchaseState | null> {
    const purchase = await this.get<SubscriptionPurchase>(`purchases/subscriptionsv2/tokens/${encodeURIComponent(ref.storeId)}`);
    const item = purchase?.lineItems?.find((i) => productOf(i.productId) === 'MONTHLY');
    if (!purchase || !item) return null;
    const known = STATUS[purchase.subscriptionState ?? ''];
    if (!known) throw new StoreUnavailableError();
    const expiresAt = date(item.expiryTime);
    const status =
      purchase.subscriptionState === 'SUBSCRIPTION_STATE_CANCELED' && (!expiresAt || expiresAt <= new Date()) ? 'ENDED' : known;
    const price = item.autoRenewingPlan?.recurringPrice;
    return {
      ...ref,
      test: !!purchase.testPurchase,
      status,
      accountToken: purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId?.toLowerCase() ?? null,
      renews: (status === 'PAID' || status === 'OVERDUE') && !!item.autoRenewingPlan?.autoRenewEnabled,
      paidAt: date(purchase.startTime),
      expiresAt,
      charge:
        item.latestSuccessfulOrderId && status !== 'PENDING'
          ? {
              id: item.latestSuccessfulOrderId,
              amountCents: price ? Number(price.units ?? 0) * 100 + Math.round((price.nanos ?? 0) / 10_000_000) : null,
              paidAt: null,
              refunded: null,
            }
          : null,
      replaces: purchase.linkedPurchaseToken ?? null,
      needsAcknowledge: purchase.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING',
    };
  }

  private async fetchThirtyDays(ref: StoreRef): Promise<StorePurchaseState | null> {
    const purchase = await this.get<ProductPurchase>(`purchases/productsv2/tokens/${encodeURIComponent(ref.storeId)}`);
    const item = purchase?.productLineItem?.find((i) => productOf(i.productId) === 'THIRTY_DAYS');
    if (!purchase || !item) return null;
    const paidAt = date(purchase.purchaseCompletionTime);
    const offer = item.productOfferDetails;
    const givenBack = !!offer?.quantity && offer.refundableQuantity === 0;
    const purchaseState = purchase.purchaseStateContext?.purchaseState;
    const status: StorePurchaseStatus | null =
      purchaseState === 'PENDING'
        ? 'PENDING'
        : purchaseState === 'CANCELLED'
          ? paidAt
            ? 'REFUNDED'
            : 'ENDED'
          : purchaseState === 'PURCHASED'
            ? givenBack
              ? 'REFUNDED'
              : 'PAID'
            : null;
    if (!status) throw new StoreUnavailableError();
    return {
      ...ref,
      test: !!purchase.testPurchaseContext,
      status,
      accountToken: purchase.obfuscatedExternalAccountId?.toLowerCase() ?? null,
      renews: false,
      paidAt,
      expiresAt: null,
      charge:
        purchase.orderId && (status === 'PAID' || status === 'REFUNDED')
          ? { id: purchase.orderId, amountCents: null, paidAt, refunded: status === 'REFUNDED' }
          : null,
      replaces: null,
      // Consuming it is also what lets the person buy 30 days again.
      needsAcknowledge: status === 'PAID' && offer?.consumptionState !== 'CONSUMPTION_STATE_CONSUMED',
    };
  }

  /** Tells Google the purchase was delivered; without this within 3 days it gives the money back. */
  async acknowledge(ref: Pick<StoreRef, 'product' | 'storeId'>): Promise<void> {
    const product = encodeURIComponent(STORE_PRODUCT_IDS[ref.product]);
    const token = encodeURIComponent(ref.storeId);
    await this.send(
      ref.product === 'MONTHLY'
        ? `purchases/subscriptions/${product}/tokens/${token}:acknowledge`
        : `purchases/products/${product}/tokens/${token}:consume`,
    );
  }

  /** Stops the next charges of a monthly subscription (account deleted or banned). The time paid stays. */
  async cancel(storeId: string): Promise<void> {
    await this.send(`purchases/subscriptionsv2/tokens/${encodeURIComponent(storeId)}:cancel`, {
      cancellationContext: { cancellationType: 'DEVELOPER_REQUESTED_STOP_PAYMENTS' },
    });
  }

  /** A Pub/Sub push: who calls is checked (a token signed by Google for our own account), then the message is read. */
  async readNotification(authorization: string | undefined, body: unknown): Promise<StoreNotification | null> {
    await this.verifyPush(authorization);
    const message = (body as { message?: { messageId?: unknown; data?: unknown } } | null)?.message;
    if (typeof message?.messageId !== 'string' || typeof message.data !== 'string') return null;
    const id = `google:${message.messageId}`;
    let notification: DeveloperNotification;
    try {
      notification = JSON.parse(Buffer.from(message.data, 'base64').toString('utf8')) as DeveloperNotification;
    } catch {
      return null;
    }
    if (!notification || notification.packageName !== this.packageName) return null;
    const { subscriptionNotification: sub, oneTimeProductNotification: once, voidedPurchaseNotification: voided } = notification;
    const ref = (product: StoreRef['product'], storeId: unknown): StoreRef | null =>
      typeof storeId === 'string' && storeId ? { store: 'GOOGLE', product, storeId, test: false } : null;
    if (sub) return { id, type: `subscription.${sub.notificationType}`, ref: ref('MONTHLY', sub.purchaseToken) };
    if (once) return { id, type: `one_time.${once.notificationType}`, ref: ref('THIRTY_DAYS', once.purchaseToken) };
    if (voided) {
      return {
        id,
        type: 'voided',
        ref: ref(voided.productType === 1 ? 'MONTHLY' : 'THIRTY_DAYS', voided.purchaseToken),
        refundedChargeId: typeof voided.orderId === 'string' ? voided.orderId : undefined,
      };
    }
    return { id, type: 'test', ref: null };
  }

  private async verifyPush(authorization: string | undefined): Promise<void> {
    const token = authorization?.match(/^Bearer (.+)$/i)?.[1];
    if (!this.push || !token) throw new UnauthorizedException('Invalid notification token');
    try {
      const { payload } = await jwtVerify(token, this.googleKeys, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: this.push.audience,
      });
      if (payload.email === this.push.email && payload.email_verified === true) return;
    } catch {
      // Refused below.
    }
    throw new UnauthorizedException('Invalid notification token');
  }

  /** Null when Google says there is no such purchase in this app. */
  private async get<T>(path: string): Promise<T | null> {
    const response = await this.request('GET', path);
    if (response.ok) return (await response.json()) as T;
    // 400: not a token at all; 404 and 410: not of this app, or too old to be kept.
    if (response.status === 400 || response.status === 404 || response.status === 410) return null;
    throw this.failed(path, response.status);
  }

  private async send(path: string, body?: object): Promise<void> {
    const response = await this.request('POST', path, body ?? {});
    if (!response.ok) throw this.failed(path, response.status);
  }

  private failed(path: string, status: number): StoreUnavailableError {
    // Without the token, which is as good as the purchase itself.
    this.logger.warn(`Google Play answered ${status} to ${path.replace(/tokens\/[^:]+/, 'tokens/…')}`);
    return new StoreUnavailableError();
  }

  /** One call to the Play Developer API (the tests answer it instead). */
  protected async request(method: 'GET' | 'POST', path: string, body?: object): Promise<Response> {
    const token = await this.token();
    try {
      return await fetch(`${API}/${encodeURIComponent(this.packageName)}/${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`Google Play did not answer: ${error instanceof Error ? error.name : 'unknown'}`);
      throw new StoreUnavailableError();
    }
  }

  /** The service account's access token, kept until a minute before it ends. */
  private async token(): Promise<string> {
    if (!this.account) throw new StoreUnavailableError();
    if (this.accessToken && this.accessToken.expiresAt > Date.now() + 60_000) return this.accessToken.value;
    try {
      const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
        .setProtectedHeader({ alg: 'RS256' })
        .setIssuer(this.account.email)
        .setAudience(TOKEN_URL)
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(await importPKCS8(this.account.privateKey, 'RS256'));
      const response = await fetch(TOKEN_URL, {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { access_token, expires_in } = (await response.json()) as { access_token: string; expires_in: number };
      this.accessToken = { value: access_token, expiresAt: Date.now() + expires_in * 1000 };
      return access_token;
    } catch (error) {
      this.logger.error(`Google refused the Play service account: ${error instanceof Error ? error.message : 'unknown'}`);
      throw new StoreUnavailableError();
    }
  }
}
