import { cityLabel } from '@lebre/shared';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, EmptyState, ErrorState, Header, IconButton, Loading, Screen } from '@/components';
import { ApiError } from '@/lib/api';
import { useSession } from '@/features/auth/session';
import { useConversations } from '@/features/conversations/api';
import { ProfileHero } from '@/features/professionals/components/ProfileHero';
import { ProfileStats, clientNewHint } from '@/features/professionals/components/ProfileStats';
import { BlockedProfile } from '@/features/safety/components/BlockedProfile';
import { ProfileMenu } from '@/features/safety/components/ProfileMenu';
import { colors, spacing } from '@/theme';
import { usePublicProfile } from '../api';

/**
 * The profile of someone who is only a client, opened by tapping the author of a review. One profile per
 * person: a professional opens the professional profile, which shows both ratings. Only the city of the
 * main address (never the street) and the rating as a client, shown from 3 ratings ("Novo no Lebre" before).
 */
export function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: user, isLoading, error, refetch } = usePublicProfile(id);
  const { me } = useSession();
  const conversations = useConversations();

  if (isLoading)
    return (
      <Screen>
        <Header />
        <Loading />
      </Screen>
    );
  // A deleted account, or someone who blocked me, answers 404. The text does not say which.
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Screen>
        <Header />
        <EmptyState title="Perfil indisponível" message="Este perfil não está mais disponível no Lebre." />
      </Screen>
    );
  }
  if (error || !user)
    return (
      <Screen>
        <Header />
        <ErrorState error={error} onRetry={() => refetch()} />
      </Screen>
    );
  if (user.isProfessional) return <Redirect href={{ pathname: '/professionals/[id]', params: { id: user.id } }} />;

  if (user.blockedByMe) return <BlockedProfile />;

  const city = user.city && cityLabel(user.city, user.state);
  const since = new Date(user.createdAt).getFullYear();
  // Chats are always client + professional and only clients start them, so someone who is only a client
  // can be messaged where a chat already exists: they asked, ordered or got a quote from me.
  const chat = conversations.data?.find((c) => c.clientId === user.id && c.professionalId === me?.id);

  return (
    <Screen>
      <Header
        right={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {chat && !chat.blocked && (
              <IconButton
                icon={MessageCircle}
                label="Mandar mensagem"
                onPress={() => router.push({ pathname: '/chats/[id]', params: { id: chat.id, name: user.name ?? '' } })}
              />
            )}
            <ProfileMenu
              self={me?.id === user.id}
              person={{ id: user.id, name: user.name, kind: 'user', city: user.city, blockedByMe: user.blockedByMe }}
            />
          </View>
        }
      />

      <ProfileHero name={user.name} photoUrl={user.photoUrl} city={city || null} badges={<Badge label="Cliente" color={colors.white} />} />

      <ProfileStats
        ratings={[{ as: 'CLIENT', ...user.asClient, newHint: clientNewHint(user.asClient.count), kept: user.clientKeptPercent }]}
        facts={[
          `${user.completedAsClient} ${user.completedAsClient === 1 ? 'serviço contratado' : 'serviços contratados'}`,
          `no Lebre desde ${since}`,
        ]}
      />

      <AppText variant="small" color={colors.muted} center>
        Profissionais avaliam clientes só com estrelas, depois de cada serviço.
      </AppText>
    </Screen>
  );
}
