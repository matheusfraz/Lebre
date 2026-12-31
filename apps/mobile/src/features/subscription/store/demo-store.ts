import { Alert, Platform } from 'react-native';
import type { PhoneStore, StorePurchase } from './store.types';

/** Demo mode: a store that sells right away and charges nothing, so the screens can be seen working. */
const listeners = new Set<(purchase: StorePurchase) => void>();

export const demoStore: PhoneStore = {
  available: true,
  connect: async () => {},
  prices: async (products) => ({ [products.MONTHLY]: 'R$ 25,00', [products.THIRTY_DAYS]: 'R$ 25,00' }),
  buy: async (product, products) => {
    await new Promise((done) => setTimeout(done, 600));
    const purchase: StorePurchase = {
      store: Platform.OS === 'ios' ? 'APPLE' : 'GOOGLE',
      productId: products[product],
      token: `demo-${Date.now()}`,
      pending: false,
      finish: async () => {},
    };
    listeners.forEach((listener) => listener(purchase));
  },
  onPurchase: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  onError: () => () => {},
  unfinished: async () => [],
  restore: async () => [],
  manage: async () => Alert.alert('Modo demonstração', 'Aqui abre a tela de assinaturas da loja.'),
};
