import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import { GooglePlayService } from '../../src/integrations/stores/google-play.service';
import { STORE_PRODUCT_IDS } from '../../src/integrations/stores/store.types';

const DAY = 24 * 3600_000;
export const PUSH_EMAIL = 'push@lebre-test.iam.gserviceaccount.com';
export const PUSH_AUDIENCE = 'https://api.lebre.test/webhooks/google';

export interface FakeGooglePurchase {
  token: string;
  product: keyof typeof STORE_PRODUCT_IDS;
  account?: string;
  /** SUBSCRIPTION_STATE_… or, of the 30 days, PENDING, PURCHASED or CANCELLED. */
  state: string;
  orderId: string;
  paidAt: number | null;
  expiresAt: number;
  renews: boolean;
  replaces?: string;
  acknowledged: boolean;
}

/** Google Play without network: answers the Play Developer API from memory, as documented, and signs its own Pub/Sub calls. */
@Injectable()
export class FakeGooglePlayService extends GooglePlayService {
  down = false;
  /** Only the acknowledgement fails. */
  acknowledgeFails = false;
  readonly cancelled: string[] = [];
  private readonly purchases = new Map<string, FakeGooglePurchase>();
  private readonly pushKey: Promise<CryptoKey>;

  constructor(config: ConfigService) {
    super(config);
    const pair = generateKeyPair('RS256', { extractable: true });
    this.pushKey = pair.then((p) => p.privateKey);
    const keys = pair.then(async (p) => createLocalJWKSet({ keys: [{ ...(await exportJWK(p.publicKey)), kid: 'g', alg: 'RS256' }] }));
    this.googleKeys = async (header, token) => (await keys)(header, token);
  }

  /** Bought on Android. The object can be changed afterwards: it is what Google answers from then on. */
  buy(product: keyof typeof STORE_PRODUCT_IDS, account?: string, more: Partial<FakeGooglePurchase> = {}): FakeGooglePurchase {
    const purchase: FakeGooglePurchase = {
      token: `token-${randomUUID()}`,
      product,
      account,
      state: product === 'MONTHLY' ? 'SUBSCRIPTION_STATE_ACTIVE' : 'PURCHASED',
      orderId: `GPA.${randomUUID()}`,
      paidAt: Date.now(),
      expiresAt: Date.now() + 30 * DAY,
      renews: product === 'MONTHLY',
      acknowledged: false,
      ...more,
    };
    this.purchases.set(purchase.token, purchase);
    return purchase;
  }

  protected override async request(method: 'GET' | 'POST', path: string): Promise<Response> {
    if (this.down) return new Response('{}', { status: 503 });
    const [, kind, token, action] = path.match(/^purchases\/([a-z0-9]+)\/(?:[^/]+\/)?tokens\/([^:]+)(?::(\w+))?$/)!;
    const p = this.purchases.get(decodeURIComponent(token));
    if (!p || (p.product === 'MONTHLY') !== kind.startsWith('subscriptions')) return new Response('{}', { status: 404 });
    if (method === 'POST') {
      if (action === 'cancel') {
        this.cancelled.push(p.token);
        p.renews = false;
        p.state = 'SUBSCRIPTION_STATE_CANCELED';
      } else {
        if (this.acknowledgeFails) return new Response('{}', { status: 500 });
        p.acknowledged = true;
      }
      return new Response('{}');
    }
    const paidAt = p.paidAt ? new Date(p.paidAt).toISOString() : undefined;
    const productId = STORE_PRODUCT_IDS[p.product];
    return Response.json(
      p.product === 'MONTHLY'
        ? {
            subscriptionState: p.state,
            startTime: paidAt,
            linkedPurchaseToken: p.replaces,
            acknowledgementState: `ACKNOWLEDGEMENT_STATE_${p.acknowledged ? 'ACKNOWLEDGED' : 'PENDING'}`,
            externalAccountIdentifiers: { obfuscatedExternalAccountId: p.account },
            lineItems: [
              {
                productId,
                expiryTime: new Date(p.expiresAt).toISOString(),
                latestSuccessfulOrderId: p.orderId,
                autoRenewingPlan: { autoRenewEnabled: p.renews, recurringPrice: { currencyCode: 'BRL', units: '25' } },
              },
            ],
          }
        : {
            orderId: p.orderId,
            purchaseCompletionTime: paidAt,
            obfuscatedExternalAccountId: p.account,
            purchaseStateContext: { purchaseState: p.state },
            productLineItem: [
              {
                productId,
                productOfferDetails: {
                  quantity: 1,
                  consumptionState: `CONSUMPTION_STATE_${p.acknowledged ? 'CONSUMED' : 'YET_TO_BE_CONSUMED'}`,
                },
              },
            ],
          },
    );
  }

  /** A real-time notification, as Pub/Sub pushes it. */
  message(content: object, messageId: string = randomUUID()) {
    const data = Buffer.from(JSON.stringify({ version: '1.0', packageName: 'com.lebre.app', ...content })).toString('base64');
    return { message: { messageId, data }, subscription: 'projects/lebre/subscriptions/play' };
  }

  async pushToken(claims: Record<string, unknown> = {}): Promise<string> {
    const jwt = new SignJWT({ email: PUSH_EMAIL, email_verified: true, aud: PUSH_AUDIENCE, ...claims });
    return jwt
      .setProtectedHeader({ alg: 'RS256', kid: 'g' })
      .setIssuer('https://accounts.google.com')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(await this.pushKey);
  }
}
