import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, Briefcase, ClipboardPlus, Heart, MessageCircle } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Avatar, Badge, Button, ErrorState, Header, IconButton, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { colors, spacing } from '@/theme';
import { useSession } from '@/features/auth/session';
import { useConversations, useStartConversation } from '@/features/conversations/api';
import { useFavorites, useProfessional, useToggleFavorite } from '../api';
import { CategoryIcons } from '../components/CategoryIcons';
import { ProfileStats, clientNewHint } from '../components/ProfileStats';
import { ReviewCard } from '../components/ReviewCard';

export function ProfessionalProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: pro, isLoading, error, refetch } = useProfessional(id);
  const favorites = useFavorites();
  const toggleFavorite = useToggleFavorite();
  const favorite = !!favorites.data?.some((f) => f.id === id);
  const { me } = useSession();
  const startChat = useStartConversation();
  const conversations = useConversations();
  // One order or service at a time with the same professional.
  const activeDeal = conversations.data?.find((c) => c.professionalId === id && c.clientId === me?.id)?.activeDeal;

  if (isLoading) return <Screen><Header /><Loading /></Screen>;
  if (error || !pro) return <Screen><Header /><ErrorState error={error} onRetry={() => refetch()} /></Screen>;

  const busy = pro.status === 'BUSY';
  const isNew = !pro.metrics || pro.metrics.ratingCount === 0;
  const mainCategory = pro.categories[0]?.category;
  const since = new Date(pro.createdAt).getFullYear();

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.sm }}>
          <Button
            label={busy ? 'Agenda cheia no momento' : activeDeal ? 'Você já tem um pedido ativo' : 'Pedir orçamento'}
            icon={ClipboardPlus}
            disabled={busy || !!activeDeal}
            onPress={() => router.push({ pathname: '/orders/new', params: { professionalId: pro.userId, categoryId: mainCategory?.id, name: pro.name ?? '' } })}
          />
          {busy && (
            <AppText variant="small" color={colors.muted} center>
              Este profissional atingiu o limite de serviços. Você pode pedir orçamentos para outros da região.
            </AppText>
          )}
        </View>
      }
    >
      <Header
        right={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <IconButton
              icon={Heart}
              label={favorite ? 'Remover dos favoritos' : 'Favoritar'}
              onPress={() =>
                toggleFavorite.mutate({
                  pro: { id: pro.userId, name: pro.name, photoUrl: pro.photoUrl, description: pro.description, rating: pro.metrics?.adjustedRating ?? null, ratingCount: pro.metrics?.ratingCount ?? 0 },
                  favorite: !favorite,
                })
              }
              iconColor={favorite ? colors.danger : colors.ink}
              iconFill={favorite ? colors.danger : undefined}
            />
            {me?.id !== pro.userId && (
              <IconButton
                icon={MessageCircle}
                label="Mandar mensagem"
                onPress={async () => {
                  if (startChat.isPending) return;
                  const chat = await startChat.mutateAsync(pro.userId);
                  router.push({ pathname: '/chats/[id]', params: { id: chat.id, name: pro.name ?? '' } });
                }}
              />
            )}
          </View>
        }
      />

      <Sticker color={colors.purple} contentStyle={{ padding: spacing.xl, alignItems: 'center', gap: spacing.md }}>
        <Avatar name={pro.name} photoUrl={pro.photoUrl} size={104} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText variant="h1" color={colors.white}>
              {pro.name}
            </AppText>
            {pro.verifiedAt && <BadgeCheck size={26} color={colors.ink} fill={colors.yellow} strokeWidth={2} />}
          </View>
          <AppText color={colors.purpleSoft}>
            {pro.city}
          </AppText>
        </View>
        {pro.categories.length > 0 && <CategoryIcons categories={pro.categories.map((c) => c.category)} labelColor={colors.white} center />}
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Badge label="Profissional" color={colors.yellowSoft} icon={Briefcase} />
          <Badge label={busy ? 'Ocupado' : 'Disponível'} color={busy ? colors.category.coral : colors.category.mint} dotColor={busy ? colors.danger : colors.success} />
          {isNew && <Badge label="Novo no Lebre" color={colors.yellow} />}
          {pro.verifiedAt && <Badge label="Documentos verificados" color={colors.white} />}
        </View>
      </Sticker>

      {/* A professional also hires services: one rating row for each role. */}
      <ProfileStats
        ratings={[
          { label: 'Como profissional', average: isNew ? null : pro.metrics!.adjustedRating, count: pro.metrics?.ratingCount ?? 0, newHint: 'ainda sem notas' },
          { label: 'Como cliente', ...pro.asClient, newHint: clientNewHint(pro.asClient.count) },
        ]}
        facts={[`${pro.completedBookings} ${pro.completedBookings === 1 ? 'serviço feito' : 'serviços feitos'}`, `no Lebre desde ${since}`]}
      />

      {pro.description && (
        <>
          <SectionHeader title="Sobre" />
          <AppText>{pro.description}</AppText>
        </>
      )}

      <SectionHeader title="Avaliações" />
      {pro.reviews.length === 0 ? (
        <AppText color={colors.muted}>Ainda sem avaliações. Profissionais novos aparecem para você com o selo “Novo no Lebre”.</AppText>
      ) : (
        pro.reviews.map((r, i) => <ReviewCard key={i} review={r} />)
      )}
    </Screen>
  );
}
