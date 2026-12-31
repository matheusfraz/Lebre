import { Injectable } from '@nestjs/common';
import { createPrivateKey, randomUUID, X509Certificate, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SignJWT } from 'jose';
import { AppStoreService, type AppStoreApi } from '../../src/integrations/stores/app-store.service';
import { STORE_PRODUCT_IDS } from '../../src/integrations/stores/store.types';

const pem = (name: string) => readFileSync(join(__dirname, 'apple-test-certs', name), 'utf8');
const der = (name: string) => new X509Certificate(pem(name)).raw;

const BUNDLE_ID = 'com.lebre.app';
export const APP_ID = 1234567890;
const DAY = 24 * 3600_000;

/** Apple's subscription status codes. */
export const STATUS = { ACTIVE: 1, EXPIRED: 2, BILLING_RETRY: 3, REVOKED: 5 } as const;

export interface FakeApplePurchase {
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  type: 'Auto-Renewable Subscription' | 'Non-Renewing Subscription';
  environment: 'Production' | 'Sandbox';
  purchaseDate: number;
  expiresDate?: number;
  revocationDate?: number;
  appAccountToken?: string;
  /** Of the subscription, not of the transaction. */
  status: number;
  renews: boolean;
}

/**
 * The App Store without network but with real signatures: what it hands out (purchases, notifications, the API's answers)
 * is signed with a test certificate chain ("not Apple"), and the API checks it with Apple's own library as in production,
 * only trusting the test root and without the online revocation check.
 */
@Injectable()
export class FakeAppStoreService extends AppStoreService {
  /** Apple answers with an error. */
  down = false;
  private readonly purchases = new Map<string, FakeApplePurchase>();
  private readonly signingKey: KeyObject = createPrivateKey(pem('leaf.key.pem'));
  private readonly x5c = ['leaf.pem', 'inter.pem', 'root.pem'].map((name) => der(name).toString('base64'));
  private seq = Date.now();

  protected override rootCertificates(): Buffer[] {
    return [der('root.pem')];
  }

  protected override onlineChecks(): boolean {
    return false;
  }

  protected override client(environment: string): AppStoreApi {
    const find = (id: string) => {
      if (this.down) throw Object.assign(new Error('down'), { httpStatusCode: 500 });
      const purchase = this.purchases.get(id);
      if (!purchase || purchase.environment !== environment) throw Object.assign(new Error('not found'), { httpStatusCode: 404 });
      return purchase;
    };
    const api = {
      getTransactionInfo: async (id: string) => ({ signedTransactionInfo: await this.jws(find(id)) }),
      getAllSubscriptionStatuses: async (id: string) => {
        const p = find(id);
        const renewal = {
          originalTransactionId: p.originalTransactionId,
          productId: p.productId,
          autoRenewProductId: p.productId,
          autoRenewStatus: p.renews ? 1 : 0,
          environment: p.environment,
          signedDate: Date.now(),
        };
        return {
          data: [
            {
              lastTransactions: [
                {
                  status: p.status,
                  originalTransactionId: p.originalTransactionId,
                  signedTransactionInfo: await this.jws(p),
                  signedRenewalInfo: await this.sign(renewal),
                },
              ],
            },
          ],
        };
      },
    };
    return api;
  }

  /** Bought on the iPhone. The object can be changed afterwards: it is what Apple answers from then on. */
  buy(product: keyof typeof STORE_PRODUCT_IDS, appAccountToken?: string, more: Partial<FakeApplePurchase> = {}): FakeApplePurchase {
    const id = String(++this.seq);
    const monthly = product === 'MONTHLY';
    const purchase: FakeApplePurchase = {
      transactionId: id,
      originalTransactionId: id,
      productId: STORE_PRODUCT_IDS[product],
      type: monthly ? 'Auto-Renewable Subscription' : 'Non-Renewing Subscription',
      environment: 'Production',
      purchaseDate: Date.now(),
      expiresDate: monthly ? Date.now() + 30 * DAY : undefined,
      appAccountToken,
      status: STATUS.ACTIVE,
      renews: monthly,
      ...more,
    };
    this.purchases.set(id, purchase);
    return purchase;
  }

  /** Apple charged another month. */
  renew(purchase: FakeApplePurchase): void {
    purchase.transactionId = String(++this.seq);
    purchase.purchaseDate = Date.now();
    purchase.expiresDate = Date.now() + 30 * DAY;
    purchase.status = STATUS.ACTIVE;
  }

  /** The purchase as StoreKit hands it to the app. */
  jws(purchase: FakeApplePurchase, overrides: Record<string, unknown> = {}): Promise<string> {
    const { status: _status, renews: _renews, ...transaction } = purchase;
    return this.sign({
      ...transaction,
      bundleId: BUNDLE_ID,
      price: 25_000,
      currency: 'BRL',
      inAppOwnershipType: 'PURCHASED',
      quantity: 1,
      signedDate: Date.now(),
      ...overrides,
    });
  }

  /** The body of an App Store Server Notification V2. */
  async notification(notificationType: string, purchase: FakeApplePurchase, notificationUUID: string = randomUUID()) {
    const data = {
      environment: purchase.environment,
      appAppleId: APP_ID,
      bundleId: BUNDLE_ID,
      signedTransactionInfo: await this.jws(purchase),
    };
    return { signedPayload: await this.sign({ notificationType, notificationUUID, version: '2.0', signedDate: Date.now(), data }) };
  }

  sign(payload: object): Promise<string> {
    return new SignJWT(payload as Record<string, unknown>).setProtectedHeader({ alg: 'ES256', x5c: this.x5c }).sign(this.signingKey);
  }
}
