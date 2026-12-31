import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { Store, StoreProduct, StorePurchaseStatus } from '../../generated/prisma/enums.js';

/**
 * What the stores sell, with the same ids in App Store Connect and in the Play Console: the monthly subscription
 * (auto-renewable) and 30 days bought once (Apple: non-renewing subscription; Google: one-time product).
 */
export const STORE_PRODUCT_IDS: Record<StoreProduct, string> = {
  MONTHLY: 'lebre_pro_monthly',
  THIRTY_DAYS: 'lebre_pro_30_days',
};

export function productOf(productId: string | null | undefined): StoreProduct | null {
  return (Object.keys(STORE_PRODUCT_IDS) as StoreProduct[]).find((p) => STORE_PRODUCT_IDS[p] === productId) ?? null;
}

/** Where a purchase is in its store: enough to ask for its state again. */
export interface StoreRef {
  store: Store;
  product: StoreProduct;
  /** Google: the purchase token. Apple: the original transaction id of a monthly one, the transaction id of 30 days. */
  storeId: string;
  /** Bought in the store's test environment, where Apple also keeps its state. */
  test: boolean;
}

export interface StoreCharge {
  /** Unique in the store: Apple's transaction id, Google's order id. */
  id: string;
  /** Null when the store does not say: the price of the plan counts. */
  amountCents: number | null;
  paidAt: Date | null;
  /** Null when this answer does not tell. */
  refunded: boolean | null;
}

/** One purchase as its store reports it at this moment. */
export interface StorePurchaseState extends StoreRef {
  status: StorePurchaseStatus;
  /** The Lebre subscription id the app sent along with the purchase: whose it is. */
  accountToken: string | null;
  renews: boolean;
  paidAt: Date | null;
  /** End of the time paid, for the monthly one. The end of the 30 days is counted here, not by the store. */
  expiresAt: Date | null;
  /** The last charge made, if any. */
  charge: StoreCharge | null;
  /** Google: the purchase this one takes the place of (subscribed again before the last one ended). */
  replaces: string | null;
  /** Google still waits to hear that it was delivered. */
  needsAcknowledge: boolean;
}

/** Something a store sent about a purchase. `ref` is null when there is nothing to do (a test, another product). */
export interface StoreNotification {
  id: string;
  type: string;
  ref: StoreRef | null;
  /** The one charge given back, when that is what it tells. */
  refundedChargeId?: string;
}

/** Not a purchase of this app, or not signed by the store. */
export class StoreVerificationError extends BadRequestException {
  constructor(reason: string) {
    super({ message: `The store purchase could not be verified: ${reason}`, code: 'invalid_purchase' });
  }
}

/** The store gave no clear answer (network, 5xx, rate limit), or is not set up here: try again later. */
export class StoreUnavailableError extends ServiceUnavailableException {
  constructor() {
    super({ message: 'Could not confirm with the store', code: 'store_unavailable' });
  }
}
