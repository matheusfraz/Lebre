import type { StoreProduct, StoreSubscription, Subscription } from '@lebre/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ApiError, api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';
import { phoneStore } from './phone-store';
import type { StoreErrorKind, StorePurchase } from './store.types';

const IOS = Platform.OS === 'ios';
const THIS_ACCOUNT = IOS ? 'neste ID Apple' : 'nesta conta do Google Play';
const IN_STORE = IOS ? 'na App Store' : 'no Google Play';

/** What the person reads, by the API's `code`. */
const REFUSED: Record<string, string> = {
  purchase_in_use: 'Esta compra já está ligada a outra conta do Lebre. Entre com a conta em que ela foi feita.',
  invalid_purchase: `Não conseguimos confirmar esta compra ${IN_STORE}. Fale com o suporte do Lebre.`,
};
const CONFIRM_LATER = 'Não conseguimos confirmar a compra agora. Se você pagou, nada se perde: abra esta tela de novo daqui a pouco.';
const STORE_ERROR: Record<Exclude<StoreErrorKind, 'cancelled'>, string> = {
  pending: 'Sua compra está esperando o pagamento ou uma aprovação. Assim que for confirmada, sua assinatura começa sozinha.',
  unavailable: `As compras estão desligadas neste celular. Confira se você entrou com sua conta ${IN_STORE}.`,
  already_owned: 'Você já tem essa compra. Toque em "Restaurar compras".',
  busy: 'Já existe uma compra em andamento. Aguarde um instante.',
  failed: 'A compra não foi concluída. Tente de novo.',
};
const OFFLINE = `Não conseguimos falar com ${IOS ? 'a App Store' : 'o Google Play'} agora. Tente de novo em instantes.`;

/** While a Pix is to be paid, how often the screen looks for the payment. */
const PAYMENT_CHECK_MS = 10_000;

type Result = 'done' | 'pending' | 'refused' | 'later';

/**
 * Buying in the App Store or Google Play. The purchase goes to the API, which checks it with the store, and is only then
 * finished on the phone: one whose confirmation was interrupted stays open in the store and is sent again the next time
 * this opens. The store also tells the API by itself, so what was paid is not lost.
 */
export function useStore(store: StoreSubscription) {
  const ready = phoneStore.available && (IOS ? store.available.ios : store.available.android);
  const [prices, setPrices] = useState<Record<string, string> | null>(null);
  const [phase, setPhase] = useState<'idle' | 'buying' | 'confirming'>('idle');
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const sending = useRef(new Set<string>());
  const { MONTHLY, THIRTY_DAYS } = store.products;

  /** `silent`: sent again by the app itself, so a refusal is not the person's business. */
  const confirm = useCallback(
    async (purchase: StorePurchase, silent = false): Promise<Result> => {
      if (sending.current.has(purchase.token)) return 'later';
      sending.current.add(purchase.token);
      if (!silent) setPhase('confirming');
      try {
        const updated = await api<Subscription>('/subscriptions/me/purchases', {
          method: 'POST',
          body: { store: purchase.store, token: purchase.token, productId: purchase.productId },
        });
        queryClient.setQueryData(keys.subscription, updated);
        void queryClient.invalidateQueries({ queryKey: keys.me });
        setMessage(undefined);
        if (purchase.pending) return 'pending';
        // Recorded: if the store does not hear it now, it comes back as unfinished and is sent again.
        await purchase.finish(purchase.productId === THIRTY_DAYS).catch(() => {});
        return 'done';
      } catch (error) {
        const code = error instanceof ApiError ? error.code : undefined;
        const refusal = code ? REFUSED[code] : undefined;
        // Apple would send another account's purchase forever. Google is left alone: what is not delivered it refunds.
        if (code === 'purchase_in_use' && purchase.store === 'APPLE') await purchase.finish(false).catch(() => {});
        if (!silent) setMessage({ text: refusal ?? CONFIRM_LATER, error: true });
        return refusal ? 'refused' : 'later';
      } finally {
        sending.current.delete(purchase.token);
        if (!silent) setPhase('idle');
      }
    },
    [THIRTY_DAYS],
  );

  const failed = useCallback((kind: StoreErrorKind) => {
    setPhase((now) => (now === 'buying' ? 'idle' : now));
    if (kind !== 'cancelled') setMessage({ text: STORE_ERROR[kind], error: kind !== 'pending' });
  }, []);

  const load = useCallback(async () => {
    const products = { MONTHLY, THIRTY_DAYS };
    await phoneStore.connect();
    setPrices(await phoneStore.prices(products));
    for (const purchase of await phoneStore.unfinished(products)) await confirm(purchase, true);
  }, [MONTHLY, THIRTY_DAYS, confirm]);

  useEffect(() => {
    if (!ready) return;
    const offPurchase = phoneStore.onPurchase((purchase) => void confirm(purchase));
    const offError = phoneStore.onError(failed);
    load().catch(() => setMessage({ text: OFFLINE, error: true }));
    return () => {
      offPurchase();
      offError();
    };
  }, [ready, load, confirm, failed]);

  // The Pix is paid in the bank app: the store tells the API, and the screen changes by itself.
  useEffect(() => {
    if (!store.pending) return;
    const timer = setInterval(() => void queryClient.invalidateQueries({ queryKey: keys.subscription, exact: true }), PAYMENT_CHECK_MS);
    return () => {
      clearInterval(timer);
      void queryClient.invalidateQueries({ queryKey: keys.me });
    };
  }, [store.pending]);

  const buy = useCallback(
    async (product: StoreProduct) => {
      if (phase !== 'idle') return;
      setMessage(undefined);
      setPhase('buying');
      try {
        await phoneStore.buy(product, { MONTHLY, THIRTY_DAYS }, store.accountToken);
      } catch {
        // What went wrong arrives in `onError`, with its reason.
      } finally {
        setPhase((now) => (now === 'buying' ? 'idle' : now));
      }
    },
    [phase, MONTHLY, THIRTY_DAYS, store.accountToken],
  );

  /** "Restaurar compras": for a new phone, or a purchase that did not show up. */
  const restore = useCallback(async () => {
    if (phase !== 'idle') return;
    setMessage(undefined);
    setPhase('confirming');
    try {
      await phoneStore.connect();
      const purchases = await phoneStore.restore({ MONTHLY, THIRTY_DAYS });
      const results: Result[] = [];
      for (const purchase of purchases) results.push(await confirm(purchase, true));
      if (results.includes('done') || results.includes('pending')) setMessage({ text: 'Suas compras foram conferidas.', error: false });
      else if (results.includes('later')) setMessage({ text: CONFIRM_LATER, error: true });
      else if (results.includes('refused')) setMessage({ text: REFUSED.purchase_in_use, error: true });
      else setMessage({ text: `Não encontramos assinatura do Lebre ${THIS_ACCOUNT}.`, error: false });
    } catch {
      setMessage({ text: OFFLINE, error: true });
    } finally {
      setPhase('idle');
    }
  }, [phase, confirm, MONTHLY, THIRTY_DAYS]);

  const retry = useCallback(() => {
    setMessage(undefined);
    load().catch(() => setMessage({ text: OFFLINE, error: true }));
  }, [load]);

  const manage = useCallback(() => {
    phoneStore.manage(MONTHLY).catch(() => setMessage({ text: OFFLINE, error: true }));
  }, [MONTHLY]);

  return { ready, prices, phase, message, buy, restore, retry, manage };
}
