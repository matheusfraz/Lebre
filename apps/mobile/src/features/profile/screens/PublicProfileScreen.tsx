import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { MapPin, MessageCircle } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Avatar, Badge, ErrorState, Header, IconButton, Loading, Screen, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useConversations } from '@/features/conversations/api';
import { ProfileStats, clientNewHint } from '@/features/professionals/components/ProfileStats';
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

  if (isLoading) return <Screen><Header /><Loading /></Screen>;
  if (error || !user) return <Screen><Header /><ErrorState error={error} onRetry={() => refetch()} /></Screen>;
  if (user.isProfessional) return <Redirect href={{ pathname: '/professionals/[id]', params: { id: user.id } }} />;

  const city = [user.city, user.state].filter(Boolean).join(', ');
  const since = new Date(user.createdAt).getFullYear();
  // Chats are always client + professional and only clients start them, so someone who is only a client
  // can be messaged where a chat already exists: they asked, ordered or got a quote from me.
  const chat = conversations.data?.find((c) => c.clientId === user.id && c.professionalId === me?.id);

  return (
    <Screen>
      <Header
        right={
          chat && (
            <IconButton
              icon={MessageCircle}
              label="Mandar mensagem"
              onPress={() => router.push({ pathname: '/chats/[id]', params: { id: chat.id, name: user.name ?? '' } })}
            />
          )
        }
      />

      <Sticker color={colors.purple} contentStyle={{ padding: spacing.xl, alignItems: 'center', gap: spacing.md }}>
        <Avatar name={user.name} photoUrl={user.photoUrl} size={104} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <AppText variant="h1" color={colors.white} center>
            {user.name ?? 'Usuário do Lebre'}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {city ? <MapPin size={15} color={colors.purpleSoft} strokeWidth={2.5} /> : null}
            <AppText color={colors.purpleSoft}>{city || 'Cidade não informada'}</AppText>
          </View>
        </View>
        <Badge label="Cliente" color={colors.white} />
      </Sticker>

      <ProfileStats
        ratings={[{ label: 'Como cliente', ...user.asClient, newHint: clientNewHint(user.asClient.count) }]}
        facts={[`${user.completedAsClient} ${user.completedAsClient === 1 ? 'serviço contratado' : 'serviços contratados'}`, `no Lebre desde ${since}`]}
      />

      <AppText variant="small" color={colors.muted} center>
        Profissionais avaliam clientes só com estrelas, depois de cada serviço.
      </AppText>
    </Screen>
  );
}
