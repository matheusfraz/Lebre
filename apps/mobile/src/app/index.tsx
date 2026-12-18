import { Redirect, useLocalSearchParams } from 'expo-router';
import { ErrorState, Loading, Screen } from '@/components';
import { useSession } from '@/features/auth/session';

/**
 * Where the app opens: the welcome screen when signed out, the terms to accept (right after the e-mail
 * code of a new account, or after a new version), the sign-up steps for a new account (name, phone,
 * address), otherwise home. `pro` keeps the "Quero trabalhar no Lebre" intent.
 */
export default function Index() {
  const { status, me, meError, reloadMe } = useSession();
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  if (status !== 'signedIn') return <Redirect href="/welcome" />;
  if (!me) return <Screen>{meError ? <ErrorState error={meError} onRetry={reloadMe} /> : <Loading />}</Screen>;
  const params = pro ? { pro } : {};
  if (me.pendingConsents?.length) return <Redirect href={{ pathname: '/terms-update', params }} />;
  if (!me.onboarded) return <Redirect href={{ pathname: '/onboarding', params }} />;
  return <Redirect href={pro ? '/pro/become' : '/home'} />;
}
