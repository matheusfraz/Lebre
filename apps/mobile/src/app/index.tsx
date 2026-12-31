import { Redirect } from 'expo-router';
import { EmptyState, ErrorState, Loading, Screen } from '@/components';
import { useSession } from '@/features/auth/session';
import { ApiError } from '@/lib/api-error';
import { signUpType } from '@/lib/sign-up-type';

/**
 * Where the app opens: the welcome screen when signed out; for a new account, client or professional (when it was not
 * chosen in "Cadastrar"), the terms to accept and the sign-up steps (name, phone, address, and the professional profile);
 * the terms again after a new version; otherwise home.
 */
export default function Index() {
  const { status, me, meError, reloadMe, signOut } = useSession();
  const type = signUpType.get();
  if (status !== 'signedIn') return <Redirect href="/welcome" />;
  // Asking again with a session the API refuses gives the same answer: the way out is the welcome screen.
  if (!me && meError instanceof ApiError && meError.status === 401)
    return (
      <Screen>
        <EmptyState
          title="Sua sessão acabou"
          message="Entre de novo para continuar."
          action="Entrar de novo"
          onAction={() => void signOut()}
        />
      </Screen>
    );
  if (!me) return <Screen>{meError ? <ErrorState error={meError} onRetry={reloadMe} /> : <Loading />}</Screen>;
  if (!me.onboarded && !type) return <Redirect href="/sign-up" />;
  if (me.pendingConsents?.length) return <Redirect href="/terms-update" />;
  if (!me.onboarded) return <Redirect href="/onboarding" />;
  if (type !== 'professional') return <Redirect href="/home" />;
  // Already a professional (signed up again with an account that has the profile): the next step, not a second profile.
  if (me.professional) return <Redirect href={me.professional.verifiedAt ? '/home' : '/pro/verification'} />;
  return <Redirect href="/pro/become" />;
}
