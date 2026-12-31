import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { X509Certificate } from 'node:crypto';
import {
  AppStoreServerAPIClient,
  AutoRenewStatus,
  Environment,
  InAppOwnershipType,
  SignedDataVerifier,
  Status,
  Type,
  VerificationException,
  VerificationStatus,
  type JWSRenewalInfoDecodedPayload,
  type JWSTransactionDecodedPayload,
  type ResponseBodyV2DecodedPayload,
} from '@apple/app-store-server-library';
import type { StorePurchaseStatus } from '../../generated/prisma/enums.js';
import { APPLE_ROOT_CA_G3_PEM } from './apple-root-ca';
import {
  productOf,
  StoreUnavailableError,
  StoreVerificationError,
  type StoreCharge,
  type StoreNotification,
  type StorePurchaseState,
  type StoreRef,
} from './store.types';

type Transaction = JWSTransactionDecodedPayload;

/** The subset of the App Store Server API used here (lets the tests answer without network). */
export type AppStoreApi = Pick<AppStoreServerAPIClient, 'getAllSubscriptionStatuses' | 'getTransactionInfo'>;

const STATUS: Record<number, StorePurchaseStatus> = {
  [Status.ACTIVE]: 'PAID',
  [Status.EXPIRED]: 'ENDED',
  [Status.BILLING_RETRY]: 'OVERDUE',
  [Status.BILLING_GRACE_PERIOD]: 'OVERDUE',
  [Status.REVOKED]: 'REFUNDED',
};

/**
 * The App Store: checks what it signs (the purchases the app sends and its server notifications) against Apple's root
 * certificate, for this app, and asks the App Store Server API for the state of a purchase. No business rules: those
 * are in modules/subscriptions/store-purchases.service.ts.
 *
 * What the phone or a notification says is only used to know which purchase to ask Apple about.
 */
@Injectable()
export class AppStoreService {
  private readonly logger = new Logger(AppStoreService.name);
  private readonly bundleId: string;
  private readonly appId?: number;
  private readonly acceptTests: boolean;
  private readonly key?: { issuerId: string; keyId: string; privateKey: string };
  private readonly verifiers = new Map<Environment, SignedDataVerifier>();
  private readonly clients = new Map<Environment, AppStoreApi>();

  constructor(config: ConfigService) {
    this.bundleId = config.get<string>('APPLE_CLIENT_ID', 'com.lebre.app');
    this.appId = Number(config.get<string>('APP_STORE_APP_ID')) || undefined;
    this.acceptTests = config.get<string>('STORE_TEST_PURCHASES', 'true') !== 'false';
    const issuerId = config.get<string>('APP_STORE_ISSUER_ID');
    const keyId = config.get<string>('APP_STORE_KEY_ID');
    // In a .env the key is one line with literal "\n" between its lines.
    const privateKey = config.get<string>('APP_STORE_PRIVATE_KEY')?.replace(/\\n/g, '\n');
    if (issuerId && keyId && privateKey) this.key = { issuerId, keyId, privateKey };
  }

  /** Purchases can be made and confirmed: the App Store Connect key is here. */
  get configured(): boolean {
    return !!this.key;
  }

  /** The purchase in a signed transaction the app got from StoreKit. */
  async readPurchase(jws: string): Promise<StoreRef> {
    const ref = this.refOf(await this.verifyTransaction(jws));
    if (!ref) throw new StoreVerificationError('not a Lebre subscription');
    return ref;
  }

  /** An App Store Server Notification V2 (`{ signedPayload }`). */
  async readNotification(body: unknown): Promise<StoreNotification> {
    const signedPayload = (body as { signedPayload?: unknown } | null)?.signedPayload;
    if (typeof signedPayload !== 'string') throw new StoreVerificationError('no signedPayload');
    const peeked = peek(signedPayload) as { data?: { environment?: string }; summary?: { environment?: string } } | null;
    const verifier = this.verifierFor(peeked?.data?.environment ?? peeked?.summary?.environment);
    const notification: ResponseBodyV2DecodedPayload = await this.verify(() => verifier.verifyAndDecodeNotification(signedPayload));
    if (!notification.notificationUUID || !notification.notificationType) throw new StoreVerificationError('no notification id');
    const signedTransaction = notification.data?.signedTransactionInfo;
    return {
      id: `apple:${notification.notificationUUID}`,
      type: [notification.notificationType, notification.subtype].filter(Boolean).join('.'),
      ref: signedTransaction ? this.refOf(await this.verifyTransaction(signedTransaction)) : null,
    };
  }

  /** The purchase as Apple reports it now, or null when Apple does not know it. */
  async fetch(ref: StoreRef): Promise<StorePurchaseState | null> {
    const client = this.client(ref.test ? Environment.SANDBOX : Environment.PRODUCTION);
    if (ref.product === 'THIRTY_DAYS') {
      const info = await this.call(() => client.getTransactionInfo(ref.storeId));
      if (!info?.signedTransactionInfo) return null;
      const transaction = await this.verifyTransaction(info.signedTransactionInfo);
      if (transaction.transactionId !== ref.storeId) throw new StoreVerificationError('state of another purchase');
      return this.stateOf(ref, transaction, transaction.revocationDate ? 'REFUNDED' : 'PAID', null);
    }
    const response = await this.call(() => client.getAllSubscriptionStatuses(ref.storeId));
    const last = (response?.data ?? [])
      .flatMap((group) => group.lastTransactions ?? [])
      .find((item) => item.originalTransactionId === ref.storeId);
    if (!last?.signedTransactionInfo || last.status === undefined) return null;
    const transaction = await this.verifyTransaction(last.signedTransactionInfo);
    if (transaction.originalTransactionId !== ref.storeId) throw new StoreVerificationError('state of another purchase');
    const status = STATUS[last.status];
    if (!status) throw new StoreUnavailableError();
    const signedRenewal = last.signedRenewalInfo;
    const renewal = signedRenewal
      ? await this.verify(() => this.verifierFor(transaction.environment).verifyAndDecodeRenewalInfo(signedRenewal))
      : null;
    return this.stateOf(ref, transaction, status, renewal);
  }

  private stateOf(
    ref: StoreRef,
    transaction: Transaction,
    status: StorePurchaseStatus,
    renewal: JWSRenewalInfoDecodedPayload | null,
  ): StorePurchaseState {
    const paidAt = transaction.purchaseDate ? new Date(transaction.purchaseDate) : null;
    const charge: StoreCharge | null = transaction.transactionId
      ? {
          id: transaction.transactionId,
          // Apple gives the price in thousandths (25000 = R$ 25,00).
          amountCents: typeof transaction.price === 'number' ? Math.round(transaction.price / 10) : null,
          paidAt,
          refunded: !!transaction.revocationDate,
        }
      : null;
    return {
      ...ref,
      status,
      accountToken: transaction.appAccountToken?.toLowerCase() ?? null,
      renews: (status === 'PAID' || status === 'OVERDUE') && renewal?.autoRenewStatus === AutoRenewStatus.ON,
      paidAt,
      expiresAt: transaction.expiresDate ? new Date(transaction.expiresDate) : null,
      charge,
      replaces: null,
      needsAcknowledge: false,
    };
  }

  private refOf(transaction: Transaction): StoreRef | null {
    const product = productOf(transaction.productId);
    if (!product || transaction.type !== (product === 'MONTHLY' ? Type.AUTO_RENEWABLE_SUBSCRIPTION : Type.NON_RENEWING_SUBSCRIPTION)) {
      return null;
    }
    // Bought by someone else in the family: it is that person's.
    if (transaction.inAppOwnershipType === InAppOwnershipType.FAMILY_SHARED) return null;
    const storeId = product === 'MONTHLY' ? transaction.originalTransactionId : transaction.transactionId;
    if (!storeId) return null;
    return { store: 'APPLE', product, storeId, test: transaction.environment === Environment.SANDBOX };
  }

  private verifyTransaction(jws: string): Promise<Transaction> {
    const verifier = this.verifierFor(peek(jws)?.environment);
    return this.verify(() => verifier.verifyAndDecodeTransaction(jws));
  }

  /** Root certificates trusted for App Store signatures (the tests trust their own instead). */
  protected rootCertificates(): Buffer[] {
    return [new X509Certificate(APPLE_ROOT_CA_G3_PEM).raw];
  }

  /** Whether certificates are also checked for revocation, online. Off only in the tests. */
  protected onlineChecks(): boolean {
    return true;
  }

  protected client(environment: Environment): AppStoreApi {
    if (!this.key) throw new StoreUnavailableError();
    let client = this.clients.get(environment);
    if (!client) {
      client = new AppStoreServerAPIClient(this.key.privateKey, this.key.keyId, this.key.issuerId, this.bundleId, environment);
      this.clients.set(environment, client);
    }
    return client;
  }

  /** Only the real store and its sandbox (App Review and TestFlight buy there), never purchases simulated in Xcode. */
  private verifierFor(value: unknown): SignedDataVerifier {
    if (value !== Environment.PRODUCTION && value !== Environment.SANDBOX) throw new StoreVerificationError('unknown environment');
    if (value === Environment.SANDBOX && !this.acceptTests) throw new StoreVerificationError('test purchases are not accepted');
    if (value === Environment.PRODUCTION && !this.appId) {
      this.logger.error('APP_STORE_APP_ID is not set: real App Store purchases cannot be verified');
      throw new StoreUnavailableError();
    }
    let verifier = this.verifiers.get(value);
    if (!verifier) {
      verifier = new SignedDataVerifier(this.rootCertificates(), this.onlineChecks(), value, this.bundleId, this.appId);
      this.verifiers.set(value, verifier);
    }
    return verifier;
  }

  private async verify<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      // A revocation check that could not reach Apple is not a bad signature: try again later.
      if (error instanceof VerificationException && error.status === VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) {
        throw new StoreUnavailableError();
      }
      throw new StoreVerificationError(error instanceof VerificationException ? VerificationStatus[error.status] : 'malformed');
    }
  }

  /** Null when Apple answers that there is no such purchase. */
  private async call<T>(run: () => Promise<T>): Promise<T | null> {
    try {
      return await run();
    } catch (error) {
      const status = (error as { httpStatusCode?: number }).httpStatusCode;
      if (status === 404) return null;
      this.logger.warn(`App Store Server API call failed (${status ?? String(error)})`);
      throw new StoreUnavailableError();
    }
  }
}

/** The JWS payload without checking it, only to pick the verifier of its environment. */
function peek(jws: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(jws.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
