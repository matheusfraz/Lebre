import type { Store } from '@lebre/shared';

/** A purchase as the store gave it to the app: what the API needs to check it with the store. */
export interface StorePurchase {
  store: Store;
  productId: string;
  /** iPhone: the transaction signed by Apple. Android: the purchase token. */
  token: string;
  /** Bought and not paid yet: a Pix still to be paid. */
  pending: boolean;
  /**
   * Tells the store it was delivered. Only after the API recorded it, and never while pending. `oneTime`: the 30 days,
   * which Google Play has to consume before they can be bought again.
   */
  finish: (oneTime: boolean) => Promise<void>;
}

export type StoreErrorKind = 'cancelled' | 'pending' | 'unavailable' | 'already_owned' | 'busy' | 'failed';

/** The store of this phone. `available` is false where the native part is missing (Expo Go, a build made before it). */
export interface PhoneStore {
  available: boolean;
  connect: () => Promise<void>;
  /** Prices as the store shows them, by product id. A product the store does not know is left out. */
  prices: (products: StoreProducts) => Promise<Record<string, string>>;
  /** Opens the store's payment sheet. The purchase arrives in `onPurchase`. */
  buy: (product: 'MONTHLY' | 'THIRTY_DAYS', products: StoreProducts, accountToken: string) => Promise<void>;
  onPurchase: (listener: (purchase: StorePurchase) => void) => () => void;
  onError: (listener: (kind: StoreErrorKind) => void) => () => void;
  /** Bought and not delivered yet: the app closed, or the network fell, before the API confirmed. */
  unfinished: (products: StoreProducts) => Promise<StorePurchase[]>;
  /** Everything this store account has of Lebre. */
  restore: (products: StoreProducts) => Promise<StorePurchase[]>;
  /** The store's own screen where the subscription is cancelled. */
  manage: (productId: string) => Promise<void>;
}

export interface StoreProducts {
  MONTHLY: string;
  THIRTY_DAYS: string;
}
