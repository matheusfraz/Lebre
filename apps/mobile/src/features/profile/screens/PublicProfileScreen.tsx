import { CLIENT_RATING_MIN_REVIEWS } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, Briefcase, Heart, MapPin, MessageCircle, Sparkles, Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Avatar, Badge, Button, ErrorState, Header, IconButton, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useConversations, useStartConversation } from '@/features/conversations/api';
import { useFavorites, useToggleFavorite } from '@/features/professionals/api';
import { ProfileStat } from '@/features/professionals/components/ProfileStat';
import { formatRating } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { usePublicProfile } from '../api';

/**
 * Someone else's profile, opened by tapping the author of a review. Only the city of their main
 * address (never the street) and their rating as a client, which shows from 3 ratings ("Novo no Lebre" before).
 */
export function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: user, isLoading, error, refetch } = usePublicProfile(id);
  const { me } = useSession();
  const conversations = useConversations();
  const startChat = useStartConversation();
  const favorites = useFavorites();
  const toggleFavorite = useToggleFavorite();

  if (isLoading) return <Screen><Header /><Loading /></Screen>;
  if (error || !user) return <Screen><Header /><ErrorState error={error} onRetry={() => refetch()} /></Screen>;

  const rating = user.asClient;
  const isNew = rating.average == null;
  const city = [user.city, user.state].filter(Boolean).join(', ');
  const pro = user.professional;
  const self = me?.id === user.id;
  const favorite = !!favorites.data?.some((f) => f.id === user.id);
  // Chats are always client + professional. A professional can be asked as usual; someone who is only a
  // client can be messaged only where a chat between the two already exists (on either side).
  const existingChat = conversations.data?.find(
    (c) => (c.clientId === me?.id && c.professionalId === user.id) || (c.professionalId === me?.id && c.clientId === user.id),
  );
  const canChat = !self && (!!pro || !!existingChat);

  async function openChat() {
    if (startChat.isPending) return;
    const chatId = pro ? (await startChat.mutateAsync(user!.id)).id : existingChat!.id;
    router.push({ pathname: '/chats/[id]', params: { id: chatId, name: user!.name ?? '' } });
  }

  return (
    <Screen>
      <Header
        right={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {pro && !self && (
              <IconButton
                icon={Heart}
                label={favorite ? 'Remover dos favoritos' : 'Favoritar'}
                onPress={() =>
                  toggleFavorite.mutate({
                    pro: { id: user.id, name: user.name, photoUrl: user.photoUrl, description: pro.description, rating: pro.rating, ratingCount: pro.ratingCount },
                    favorite: !favorite,
                  })
                }
                iconColor={favorite ? colors.danger : colors.ink}
                iconFill={favorite ? colors.danger : undefined}
              />
            )}
            {canChat && <IconButton icon={MessageCircle} label="Mandar mensagem" onPress={openChat} />}
          </View>
        }
      />

      <Sticker color={colors.purple} contentStyle={{ padding: spacing.xl, alignItems: 'center', gap: spacing.md }}>
        <Avatar name={user.name} photoUrl={user.photoUrl} size={104} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText variant="h1" color={colors.white} center style={{ flexShrink: 1 }}>
              {user.name ?? 'Usuário do Lebre'}
            </AppText>
            {pro?.verifiedAt && <BadgeCheck size={26} color={colors.ink} fill={colors.yellow} strokeWidth={2} accessibilityLabel="Documentos verificados" />}
          </View>
          {city ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MapPin size={15} color={colors.purpleSoft} strokeWidth={2.5} />
              <AppText variant="small" color={colors.purpleSoft} style={{ fontWeight: '700' }}>
                {city}
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
          {/* A professional is also a client: one badge says which. */}
          {pro ? <Badge label="Profissional" color={colors.yellowSoft} icon={Briefcase} /> : <Badge label="Cliente" color={colors.white} />}
          {isNew && <Badge label="Novo no Lebre" color={colors.yellow} icon={Sparkles} />}
        </View>
      </Sticker>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <ProfileStat value={isNew ? '—' : formatRating(rating.average!)} label={isNew ? 'Novo no Lebre' : `${rating.count} ${rating.count === 1 ? 'nota' : 'notas'}`} />
        <ProfileStat value={String(user.completedAsClient)} label="Contratados" />
        <ProfileStat value={String(new Date(user.createdAt).getFullYear())} label="Desde" />
      </View>

      <SectionHeader title="Nota como cliente" />
      <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        {isNew ? (
          <Badge label="Novo no Lebre" color={colors.purpleSoft} icon={Sparkles} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {Array.from({ length: 5 }, (_, s) => (
                <Star key={s} size={20} color={colors.ink} fill={s < Math.round(rating.average!) ? colors.yellow : colors.white} strokeWidth={2} />
              ))}
            </View>
            <AppText variant="h3">
              {formatRating(rating.average!)} ({rating.count} {rating.count === 1 ? 'nota' : 'notas'})
            </AppText>
          </View>
        )}
        <AppText variant="small">
          {isNew
            ? `A média aparece depois de ${CLIENT_RATING_MIN_REVIEWS} serviços avaliados pelos profissionais.`
            : 'Média das estrelas que os profissionais deram depois dos serviços.'}
        </AppText>
      </Sticker>

      {pro && (
        <Button
          label="Ver perfil de profissional"
          icon={Briefcase}
          variant="secondary"
          onPress={() => router.push({ pathname: '/professionals/[id]', params: { id: user.id } })}
        />
      )}
    </Screen>
  );
}
