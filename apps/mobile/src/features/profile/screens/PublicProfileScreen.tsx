import { cityLabel } from '@lebre/shared';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { Badge, EmptyState, ErrorState, IconButton, Loading } from '@/components';
import { ApiError } from '@/lib/api';
import { useSession } from '@/features/auth/session';
import { useConversations } from '@/features/conversations/api';
import { BlockedProfile } from '@/features/safety/components/BlockedProfile';
import { ProfileMenu } from '@/features/safety/components/ProfileMenu';
import { colors } from '@/theme';
import { usePublicProfile } from '../api';
import { ProfileCard } from '../components/ProfileCard';
import { ProfileHeader } from '../components/ProfileHeader';
import { ClientRatingNote } from '../components/ProfileNumbers';
import { PROFILE_BUTTON, ProfilePage } from '../components/ProfilePage';

/**
 * The profile of someone who is only a client, opened by tapping the author of a review. One profile per
 * person: a professional opens the professional profile, which shows both ratings. Only the city of the
 * main address (never the street) and the rating as a client, shown once 3 people rated them ("Novo no Lebre" before).
 */
export function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: user, isLoading, error, refetch } = usePublicProfile(id);
  const { me } = useSession();
  const conversations = useConversations();

  if (isLoading)
    return (
      <ProfilePage>
        <Loading />
      </ProfilePage>
    );
  // A deleted account, or someone who blocked me, answers 404. The text does not say which.
  if (error instanceof ApiError && error.status === 404) {
    return (
      <ProfilePage>
        <EmptyState title="Perfil indisponível" message="Este perfil não está mais disponível no Lebre." />
      </ProfilePage>
    );
  }
  if (error || !user)
    return (
      <ProfilePage>
        <ErrorState error={error} onRetry={() => refetch()} />
      </ProfilePage>
    );
  if (user.isProfessional) return <Redirect href={{ pathname: '/professionals/[id]', params: { id: user.id } }} />;

  if (user.blockedByMe) return <BlockedProfile />;

  const rating = { ...user.asClient, kept: user.clientKeptPercent };
  const city = user.city && cityLabel(user.city, user.state);
  // Chats are always client + professional and only clients start them, so someone who is only a client
  // can be messaged where a chat already exists: they asked, ordered or got a quote from me.
  const chat = conversations.data?.find((c) => c.clientId === user.id && c.professionalId === me?.id);

  return (
    <ProfilePage
      header={
        <ProfileHeader
          name={user.name}
          photoUrl={user.photoUrl}
          city={city || null}
          since={user.createdAt}
          badge={<Badge label="Cliente" color={colors.white} />}
        />
      }
      actions={
        <>
          {chat && !chat.blocked && (
            <IconButton
              size={PROFILE_BUTTON}
              icon={MessageCircle}
              label="Mandar mensagem"
              onPress={() => router.push({ pathname: '/chats/[id]', params: { id: chat.id, name: user.name ?? '' } })}
            />
          )}
          <ProfileMenu
            self={me?.id === user.id}
            person={{ id: user.id, name: user.name, kind: 'user', city: user.city, blockedByMe: user.blockedByMe }}
          />
        </>
      }
    >
      <ProfileCard professional={false} rating={rating} done={user.completedAsClient} />

      <ClientRatingNote rating={rating} />
    </ProfilePage>
  );
}
