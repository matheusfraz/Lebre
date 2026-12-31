import type * as ExpoIapModule from 'expo-iap';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { env } from '@/lib/env';
import { demoStore } from './demo-store';
import type { PhoneStore, StoreErrorKind, StorePurchase } from './store.types';

type ExpoIap = typeof ExpoIapModule;

const IOS = Platform.OS === 'ios';

/** Two purchases of 30 days can be running one after the other. */
const RESTORE_DAYS = 70;

/**
 * App Store (StoreKit 2) and Google Play Billing, through expo-iap. Its native part is looked up first: Expo Go, the
 * web and a build made before it was added have none, and loading the library there would crash.
 */
function load(): ExpoIap | null {
  if (Platform.OS === 'web' || !requireOptionalNativeModule('ExpoIap')) return null;
  try {
    return require('expo-iap') as ExpoIap;
  } catch {
    return null;
  }
}

function nativeStore(iap: ExpoIap): PhoneStore {
  let connecting: Promise<unknown> | null = null;
  // The offer of the monthly base plan, which Google Play asks for when buying. Filled by `prices`.
  let monthlyOffer: string | null = null;

  const toPurchase = (purchase: ExpoIapModule.Purchase): StorePurchase | null => {
    if (!purchase.purchaseToken) return null;
    return {
      store: IOS ? 'APPLE' : 'GOOGLE',
      productId: purchase.productId,
      token: purchase.purchaseToken,
      pending: purchase.purchaseState === 'pending',
      finish: async (oneTime) => {
        await iap.finishTransaction({ purchase, isConsumable: !IOS && oneTime });
      },
    };
  };
  const list = (purchases: ExpoIapModule.Purchase[]) => purchases.map(toPurchase).filter((p): p is StorePurchase => p !== null);

  const kindOf = (code: unknown): StoreErrorKind => {
    switch (code) {
      case iap.ErrorCode.UserCancelled:
        return 'cancelled';
      // Apple: a Pix to be paid, or someone in the family who has to approve. It arrives later as a purchase.
      case iap.ErrorCode.Pending:
      case iap.ErrorCode.DeferredPayment:
        return 'pending';
      case iap.ErrorCode.AlreadyOwned:
        return 'already_owned';
      case iap.ErrorCode.PurchaseInProgress:
        return 'busy';
      case iap.ErrorCode.BillingUnavailable:
      case iap.ErrorCode.IapNotAvailable:
      case iap.ErrorCode.FeatureNotSupported:
        return 'unavailable';
      default:
        return 'failed';
    }
  };

  return {
    available: true,
    connect: async () => {
      connecting ??= iap.initConnection();
      try {
        await connecting;
      } catch (error) {
        connecting = null;
        throw error;
      }
    },
    prices: async (products) => {
      let found: (ExpoIapModule.Product | ExpoIapModule.ProductSubscription)[];
      if (IOS) {
        // Together: whether the 30 days, a subscription that does not renew, count as a subscription depends on the library.
        found = (await iap.fetchProducts({ skus: [products.MONTHLY, products.THIRTY_DAYS], type: 'all' })) ?? [];
      } else {
        // Asked one at a time: Google Play has them in two lists, and one that fails does not hide the other.
        const asked = await Promise.allSettled([
          iap.fetchProducts({ skus: [products.MONTHLY], type: 'subs' }),
          iap.fetchProducts({ skus: [products.THIRTY_DAYS], type: 'in-app' }),
        ]);
        if (asked[0].status === 'rejected' && asked[1].status === 'rejected') throw asked[0].reason;
        found = asked.flatMap((r) => (r.status === 'fulfilled' ? (r.value ?? []) : []));
        const monthly = found.find((p) => p.id === products.MONTHLY) as ExpoIapModule.ProductSubscription | undefined;
        const phases = (o: ExpoIapModule.SubscriptionOffer) => o.pricingPhasesAndroid?.pricingPhaseList.length ?? 1;
        // The base plan itself is the offer with a single price: any other has a promotional one first.
        const base = [...(monthly?.subscriptionOffers ?? [])].filter((o) => o.offerTokenAndroid).sort((x, y) => phases(x) - phases(y))[0];
        monthlyOffer = base?.offerTokenAndroid ?? null;
      }
      return Object.fromEntries(found.map((p) => [p.id, p.displayPrice]));
    },
    buy: async (product, products, accountToken) => {
      const sku = products[product];
      // Never finished automatically: only once the API recorded the purchase.
      if (product === 'MONTHLY') {
        await iap.requestPurchase({
          type: 'subs',
          request: {
            apple: { sku, appAccountToken: accountToken },
            google: {
              skus: [sku],
              obfuscatedAccountId: accountToken,
              subscriptionOffers: monthlyOffer ? [{ sku, offerToken: monthlyOffer }] : undefined,
            },
          },
        });
        return;
      }
      await iap.requestPurchase({
        type: 'in-app',
        request: { apple: { sku, appAccountToken: accountToken }, google: { skus: [sku], obfuscatedAccountId: accountToken } },
      });
    },
    onPurchase: (listener) => {
      const subscription = iap.purchaseUpdatedListener((purchase) => {
        const mine = toPurchase(purchase);
        if (mine) listener(mine);
      });
      return () => subscription.remove();
    },
    onError: (listener) => {
      const subscription = iap.purchaseErrorListener((error) => listener(kindOf(error.code)));
      return () => subscription.remove();
    },
    unfinished: async (products) => {
      if (IOS) return list(await iap.getPendingTransactionsIOS());
      // Google lists the running subscription every time: once acknowledged there is nothing left to do with it.
      const all = await iap.getAvailablePurchases();
      return list(all.filter((p) => !(p.productId === products.MONTHLY && 'isAcknowledgedAndroid' in p && p.isAcknowledgedAndroid)));
    },
    restore: async (products) => {
      await iap.restorePurchases();
      const all = await iap.getAvailablePurchases();
      if (!IOS) return list(all);
      // Apple gives the whole history. What can still count: the last month charged and the 30 days bought lately.
      const newest = [...all].sort((a, b) => b.transactionDate - a.transactionDate);
      const monthly = newest.find((p) => p.productId === products.MONTHLY);
      const since = Date.now() - RESTORE_DAYS * 86_400_000;
      return list([
        ...(monthly ? [monthly] : []),
        ...newest.filter((p) => p.productId === products.THIRTY_DAYS && p.transactionDate > since),
      ]);
    },
    manage: (productId) =>
      iap.deepLinkToSubscriptions({ skuAndroid: productId, packageNameAndroid: Constants.expoConfig?.android?.package ?? 'com.lebre.app' }),
  };
}

const missing: PhoneStore = {
  available: false,
  connect: async () => {},
  prices: async () => ({}),
  buy: () => Promise.reject(new Error('No store in this build')),
  onPurchase: () => () => {},
  onError: () => () => {},
  unfinished: async () => [],
  restore: async () => [],
  manage: async () => {},
};

const iap = env.demo ? null : load();

export const phoneStore: PhoneStore = env.demo ? demoStore : iap ? nativeStore(iap) : missing;
