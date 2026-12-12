import { router } from 'expo-router';
import { EmptyState, Header, Screen } from '@/components';

/**
 * In place of the profile of someone I blocked, reached from an old link (a past order, a review).
 * Blocked people show only in Usuários bloqueados, where they can be unblocked.
 */
export function BlockedProfile() {
  return (
    <Screen>
      <Header />
      <EmptyState
        title="Você bloqueou esta pessoa"
        message="Para ver o perfil de novo, desbloqueie em Usuários bloqueados."
        action="Usuários bloqueados"
        onAction={() => router.push('/profile/blocked')}
      />
    </Screen>
  );
}
