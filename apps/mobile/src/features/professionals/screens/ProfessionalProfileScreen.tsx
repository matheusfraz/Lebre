import { cityLabel } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { ClipboardPlus, Heart, MessageCircle } from 'lucide-react-native';
import { Alert, View } from 'react-native';
import { AppText, Button, EmptyState, ErrorState, IconButton, Loading } from '@/components';
import { ApiError } from '@/lib/api';
import { colors, spacing } from '@/theme';
import { useSession } from '@/features/auth/session';
import { useConversations, useStartConversation } from '@/features/conversations/api';
import { ProfessionalBadges } from '@/features/profile/components/ProfessionalBadges';
import { ProfileAbout } from '@/features/profile/components/ProfileAbout';
import { ProfileCard } from '@/features/profile/components/ProfileCard';
import { AsClientLine, ProfileNumbers } from '@/features/profile/components/ProfileNumbers';
import { PROFILE_BUTTON, ProfilePage } from '@/features/profile/components/ProfilePage';
import { ProfileReviews } from '@/features/profile/components/ProfileReviews';
import { BlockedProfile } from '@/features/safety/components/BlockedProfile';
import { ProfileMenu } from '@/features/safety/components/ProfileMenu';
import { WorkPhotos } from '../components/WorkPhotos';
import { useFavorites, useProfessional, useToggleFavorite } from '../api';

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

  if (isLoading)
    return (
      <ProfilePage plain>
        <Loading />
      </ProfilePage>
    );
  // A deleted account, or someone who blocked me, answers 404. The text does not say which.
  if (error instanceof ApiError && error.status === 404) {
    return (
      <ProfilePage plain>
        <EmptyState title="Perfil indisponível" message="Este perfil não está mais disponível no Lebre." />
      </ProfilePage>
    );
  }
  if (error || !pro)
    return (
      <ProfilePage plain>
        <ErrorState error={error} onRetry={() => refetch()} />
      </ProfilePage>
    );

  if (pro.blockedByMe) return <BlockedProfile />;

  const busy = pro.status === 'BUSY';
  const away = pro.status === 'SUSPENDED';
  const mainCategory = pro.categories[0]?.category;
  const rating = { average: pro.metrics?.averageRating ?? null, count: pro.metrics?.ratingCount ?? 0, kept: pro.keptPercent };
  const self = me?.id === pro.userId;

  return (
    <ProfilePage
      actions={
        <>
          <IconButton
            round
            size={PROFILE_BUTTON}
            icon={Heart}
            label={favorite ? 'Remover dos favoritos' : 'Favoritar'}
            onPress={() =>
              toggleFavorite.mutate({
                pro: {
                  id: pro.userId,
                  name: pro.name,
                  photoUrl: pro.photoUrl,
                  description: pro.description,
                  rating: pro.metrics?.averageRating ?? null,
                  ratingCount: pro.metrics?.ratingCount ?? 0,
                },
                favorite: !favorite,
              })
            }
            iconColor={favorite ? colors.danger : colors.ink}
            iconFill={favorite ? colors.danger : undefined}
          />
          {!self && (
            <IconButton
              round
              size={PROFILE_BUTTON}
              icon={MessageCircle}
              label="Mandar mensagem"
              onPress={async () => {
                if (startChat.isPending) return;
                try {
                  const chat = await startChat.mutateAsync(pro.userId);
                  router.push({ pathname: '/chats/[id]', params: { id: chat.id, name: pro.name ?? '' } });
                } catch (e) {
                  Alert.alert('Não deu para abrir a conversa', (e as Error).message);
                }
              }}
            />
          )}
          <ProfileMenu
            self={self}
            person={{
              id: pro.userId,
              name: pro.name,
              kind: 'professional',
              category: mainCategory?.name,
              city: pro.city,
              blockedByMe: pro.blockedByMe,
            }}
          />
        </>
      }
      footer={
        <View style={{ gap: spacing.sm }}>
          <Button
            label={
              away
                ? 'Não recebe pedidos agora'
                : busy
                  ? 'Agenda cheia no momento'
                  : activeDeal
                    ? 'Você já tem um pedido ativo'
                    : 'Pedir orçamento'
            }
            icon={ClipboardPlus}
            disabled={busy || away || !!activeDeal}
            onPress={() =>
              router.push({
                pathname: '/orders/new',
                params: { professionalId: pro.userId, categoryId: mainCategory?.id, name: pro.name ?? '' },
              })
            }
          />
          {busy && (
            <AppText variant="small" color={colors.muted} center>
              Este profissional atingiu o limite de serviços. Você pode pedir orçamentos para outros da região.
            </AppText>
          )}
        </View>
      }
    >
      <ProfileCard
        name={pro.name}
        photoUrl={pro.photoUrl}
        rating={rating}
        city={`Atende em ${cityLabel(pro.city, pro.state)}`}
        verified={!!pro.verifiedAt}
        categories={pro.categories.map((c) => c.category)}
        badges={<ProfessionalBadges status={pro.status} />}
      />

      <ProfileNumbers professional done={pro.completedBookings} kept={pro.keptPercent} since={pro.createdAt} />

      <ProfileReviews
        reviews={pro.reviews}
        count={rating.count}
        empty="Ainda sem avaliações. Elas aparecem aqui depois dos primeiros serviços."
      />

      <WorkPhotos
        photos={pro.workPhotos}
        onReport={
          self
            ? undefined
            : (photo) => router.push({ pathname: '/report/[id]', params: { id: pro.userId, name: pro.name ?? '', workPhotoId: photo.id } })
        }
      />

      <ProfileAbout description={pro.description} />

      {/* A professional also hires services: their rating as a client shows apart from the one for their work. */}
      <AsClientLine rating={{ ...pro.asClient, kept: pro.clientKeptPercent }} />
    </ProfilePage>
  );
}
