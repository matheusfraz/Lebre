import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Me } from '@lebre/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { DEMO_CODE, demoAccountExists, startDemoAccount } from '@/lib/demo';
import { env } from '@/lib/env';
import { registerForPush, unregisterFromPush } from '@/lib/push';
import { keys, queryClient } from '@/lib/query';
import { useRealtime } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import { signUpType } from '@/lib/sign-up-type';
import { AccountNotFound, type CodeRequest, requestEmailCode } from './email-code';
import { signInWithApple as appleSignIn, signInWithGoogle as googleSignIn, signOutGoogle } from './social';

/**
 * The signed-in user. Screens that fetch it again (sign-up steps) pass these same options:
 * `fetchQuery` with only the key fails with "Missing queryFn" when nothing is observing it at that moment.
 */
export const meQueryOptions = { queryKey: keys.me, queryFn: () => api<Me>('/users/me') };

type Status = 'loading' | 'signedOut' | 'signedIn';

interface SessionContextValue {
  status: Status;
  /** Everyone uses the app as a client; `me.professional` also unlocks the "Trabalho" tab. */
  me: Me | undefined;
  /** Loading `me` failed (signed in): the app shows a retry instead of guessing the sign-up state. */
  meError: Error | null;
  reloadMe: () => void;
  /**
   * Sign-in and sign-up: a 6-digit code sent to the e-mail (Supabase Auth), or Google, or Apple (iPhone). Without
   * client or professional chosen in "Cadastrar", an e-mail that has no account throws `AccountNotFound`.
   */
  sendCode: (email: string) => Promise<CodeRequest>;
  verifyCode: (email: string, code: string) => Promise<void>;
  /** Throw `SignInCancelled` when the person closes the sheet. A new account then goes through the same sign-up steps. */
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
}

const DEMO_KEY = 'lebre.demo.signedIn';

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    if (!supabase) {
      void AsyncStorage.getItem(DEMO_KEY).then((v) => setStatus(v ? 'signedIn' : 'signedOut'));
      return;
    }
    void supabase.auth.getSession().then(({ data }) => setStatus(data.session ? 'signedIn' : 'signedOut'));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Also when the session ends by itself: the next person on this phone must not see what was loaded before.
      if (event === 'SIGNED_OUT') queryClient.clear();
      setStatus(session ? 'signedIn' : 'signedOut');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const meQuery = useQuery({ ...meQueryOptions, enabled: status === 'signedIn' });

  useRealtime(status === 'signedIn');
  useEffect(() => {
    if (status === 'signedIn') void registerForPush();
  }, [status]);

  const sendCode = useCallback(async (email: string): Promise<CodeRequest> => {
    const create = signUpType.get() !== null;
    if (supabase) return requestEmailCode(supabase, email, create);
    if (!create && !(await demoAccountExists(email))) throw new AccountNotFound();
    return 'sent';
  }, []);

  const verifyCode = useCallback(async (email: string, code: string) => {
    if (!supabase) {
      if (env.demo && code === DEMO_CODE) {
        await startDemoAccount(email);
        queryClient.removeQueries({ queryKey: keys.me });
        await AsyncStorage.setItem(DEMO_KEY, '1');
        setStatus('signedIn');
        return;
      }
      throw new Error('Código inválido.');
    }
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (!error) return;
    // The App Store review account types a fixed PIN here instead of the code (the API knows which e-mail).
    const review = await api<{ tokenHash: string }>('/auth/review-sign-in', { method: 'POST', body: { email, code } }).catch(() => null);
    if (review && !(await supabase.auth.verifyOtp({ token_hash: review.tokenHash, type: 'magiclink' })).error) return;
    throw new Error('Código inválido ou expirado.');
  }, []);

  // `me` is fetched again once the API has the name (Apple sends it after the session opens), so the sign-up step shows it.
  const signInWithGoogle = useCallback(async () => {
    await googleSignIn();
    await queryClient.invalidateQueries({ queryKey: keys.me });
  }, []);
  const signInWithApple = useCallback(async () => {
    await appleSignIn();
    await queryClient.invalidateQueries({ queryKey: keys.me });
  }, []);

  const closeSession = useCallback(async () => {
    signUpType.clear();
    // Needs the session, so it comes before closing it.
    await unregisterFromPush();
    await signOutGoogle().catch(() => undefined);
    // Only this phone: the default would also sign the person out of their other devices, and without internet it
    // would leave the session here.
    await supabase?.auth.signOut({ scope: 'local' });
    await AsyncStorage.removeItem(DEMO_KEY);
    queryClient.clear();
    setStatus('signedOut');
  }, []);

  // One at a time: the delete account screen and the effect below may both ask for it.
  const closing = useRef<Promise<void> | null>(null);
  const signOut = useCallback(() => {
    closing.current ??= closeSession().finally(() => {
      closing.current = null;
    });
    return closing.current;
  }, [closeSession]);

  // The account was deleted (on another phone, or by the support) with this one still signed in: back to the welcome
  // screen. Not on every 401: the API also answers that when it could not check the token at that moment.
  const deleted = status === 'signedIn' && meQuery.error instanceof ApiError && meQuery.error.code === 'account_deleted';
  useEffect(() => {
    if (deleted) void signOut();
  }, [deleted, signOut]);

  const reloadMe = meQuery.refetch;
  const value = useMemo(
    () => ({
      status,
      me: meQuery.data,
      meError: meQuery.error,
      reloadMe: () => void reloadMe(),
      sendCode,
      verifyCode,
      signInWithGoogle,
      signInWithApple,
      signOut,
    }),
    [status, meQuery.data, meQuery.error, reloadMe, sendCode, verifyCode, signInWithGoogle, signInWithApple, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
