import { Redirect, useLocalSearchParams } from 'expo-router';
import { ErrorState, Loading, Screen } from '@/components';
import { useSession } from '@/features/auth/session';
import { proIntent } from '@/lib/pro-intent';

/**
 * Where the app opens: the welcome screen when signed out, the terms to accept (right after the e-mail
 * code of a new account, or after a new version), the sign-up steps for a new account (name, phone,
 * address), otherwise home. `pro` keeps the "Quero trabalhar no Lebre" intent.
 */
export default function Index() {
  const { status, me, meError, reloadMe } = useSession();
  const search = useLocalSearchParams<{ pro?: string }>();
  // The params can be lost on the way (see lib/pro-intent), so the intent kept in memory counts too.
  const pro = search.pro ?? (proIntent.has() ? '1' : undefined);
  if (status !== 'signedIn') return <Redirect href="/welcome" />;
  if (!me) return <Screen>{meError ? <ErrorState error={meError} onRetry={reloadMe} /> : <Loading />}</Screen>;
  const params = pro ? { pro } : {};
  if (me.pendingConsents?.length) return <Redirect href={{ pathname: '/terms-update', params }} />;
  if (!me.onboarded) return <Redirect href={{ pathname: '/onboarding', params }} />;
  if (!pro) return <Redirect href="/home" />;
  // Already a professional (signed in again with an account that has the profile): the next step, not a second profile.
  if (me.professional) return <Redirect href={me.professional.verifiedAt ? '/home' : '/pro/verification'} />;
  return <Redirect href="/pro/become" />;
}
