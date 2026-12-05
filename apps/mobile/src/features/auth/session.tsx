import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Me } from '@lebre/shared';
import { normalizePhoneBR } from '@lebre/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { env } from '@/lib/env';
import { registerForPush } from '@/lib/push';
import { keys, queryClient } from '@/lib/query';
import { useRealtime } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';

type Status = 'loading' | 'signedOut' | 'signedIn';
export type Mode = 'client' | 'professional';

interface SessionContextValue {
  status: Status;
  me: Me | undefined;
  /** Which side of the app is showing. Only people with a professional profile can switch. */
  mode: Mode;
  setMode: (mode: Mode) => void;
  sendCode: (phone: string) => Promise<void>;
  verifyCode: (phone: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const DEMO_KEY = 'lebre.demo.signedIn';

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [mode, setMode] = useState<Mode>('client');

  useEffect(() => {
    if (!supabase) {
      AsyncStorage.getItem(DEMO_KEY).then((v) => setStatus(v ? 'signedIn' : 'signedOut'));
      return;
    }
    supabase.auth.getSession().then(({ data }) => setStatus(data.session ? 'signedIn' : 'signedOut'));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setStatus(session ? 'signedIn' : 'signedOut'));
    return () => data.subscription.unsubscribe();
  }, []);

  const meQuery = useQuery({ queryKey: keys.me, queryFn: () => api<Me>('/users/me'), enabled: status === 'signedIn' });

  useRealtime(status === 'signedIn');
  useEffect(() => {
    if (status === 'signedIn') registerForPush();
  }, [status]);

  const sendCode = useCallback(async (phone: string) => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOtp({ phone: normalizePhoneBR(phone) });
    if (error) throw new Error('Não conseguimos enviar o código. Confira o número.');
  }, []);

  const verifyCode = useCallback(async (phone: string, code: string) => {
    if (!supabase) {
      if (env.demo && code.length === 6) {
        await AsyncStorage.setItem(DEMO_KEY, '1');
        setStatus('signedIn');
        return;
      }
      throw new Error('Código inválido.');
    }
    const { error } = await supabase.auth.verifyOtp({ phone: normalizePhoneBR(phone), token: code, type: 'sms' });
    if (error) throw new Error('Código inválido ou expirado.');
  }, []);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    await AsyncStorage.removeItem(DEMO_KEY);
    queryClient.clear();
    setMode('client');
    setStatus('signedOut');
  }, []);

  const value = useMemo(
    () => ({ status, me: meQuery.data, mode, setMode, sendCode, verifyCode, signOut }),
    [status, meQuery.data, mode, sendCode, verifyCode, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
