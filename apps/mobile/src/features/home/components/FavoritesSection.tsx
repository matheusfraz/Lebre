import type { FavoriteProfessional } from '@lebre/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Heart, Star, WifiOff } from 'lucide-react-native';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { AppText, Avatar, FittedText, GridBackground, Hint, Loading, PAGE_MARGIN, SectionHeader, Sticker } from '@/components';
import { useFavorites } from '@/features/professionals/api';
import { formatRating } from '@/lib/format';
import { border, colors, pageStyles, radius, spacing } from '@/theme';

const PERSON_WIDTH = 76;
const PHOTO = 66;
const HEART_COLOR = '#FF5A5F';
const MIN_GAP = spacing.sm;
/** Part of the last person in sight: cut at the edge of the card, it shows that there is more to the side. */
const PEEK = 0.55;

/** "Seus favoritos": the professionals saved with the heart, together in a purple card like the ones of the carousel. */
export function FavoritesSection() {
  const favorites = useFavorites();
  return (
    <>
      <SectionHeader title="Seus favoritos" />
      {favorites.isLoading ? (
        <Loading />
      ) : favorites.data?.length ? (
        <FavoritesCard pros={favorites.data} />
      ) : favorites.isError ? (
        <Hint
          icon={WifiOff}
          color={colors.purple}
          text="Não foi possível carregar os favoritos. Puxe a tela para baixo para tentar de novo."
        />
      ) : (
        <NoFavorites />
      )}
    </>
  );
}

function FavoritesCard({ pros }: { pros: FavoriteProfessional[] }) {
  const row = useWindowDimensions().width - 2 * (PAGE_MARGIN + border.width) - spacing.md;
  const whole = Math.floor(row / (PERSON_WIDTH + MIN_GAP) - PEEK);
  const gap = row / (whole + PEEK) - PERSON_WIDTH;
  return (
    <Sticker shadow={false} color={colors.purple} contentStyle={{ paddingVertical: spacing.lg, gap: 10 }}>
      <GridBackground cell={32} color={colors.purple} line={pageStyles.home.gridLine} />
      <AppText variant="h3" color={colors.white} style={{ paddingHorizontal: spacing.lg }}>
        Chame quem você já gostou
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.md, paddingTop: 4, gap }}
      >
        {pros.map((p) => (
          <Favorite key={p.id} pro={p} />
        ))}
      </ScrollView>
    </Sticker>
  );
}

/** Photo with a heart at the corner and the stars on a yellow tag, and the first name below. */
function Favorite({ pro }: { pro: FavoriteProfessional }) {
  // Same rule as the profile: no review yet means "Novo" instead of a rating.
  const rating = pro.rating === null || pro.ratingCount === 0 ? null : formatRating(pro.rating);
  return (
    <Pressable
      onPress={() => router.push(`/professionals/${pro.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${pro.name}, ${rating ? `nota ${rating}` : 'novo no Lebre'}`}
      style={({ pressed }) => ({ width: PERSON_WIDTH, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ width: PHOTO, height: PHOTO }}>
        <Avatar name={pro.name} photoUrl={pro.photoUrl} size={PHOTO} round tint={colors.white} />
        <View
          style={{
            position: 'absolute',
            top: -3,
            right: -5,
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: 2,
            borderColor: colors.ink,
            backgroundColor: colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Heart size={14} color={colors.ink} fill={HEART_COLOR} strokeWidth={2.4} />
        </View>
      </View>
      {/* Over the lower edge of the photo. */}
      <View
        style={{
          marginTop: -13,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
          paddingHorizontal: 7,
          borderRadius: radius.pill,
          borderWidth: 2,
          borderColor: colors.ink,
          backgroundColor: colors.yellow,
        }}
      >
        {rating && <Star size={11} color={colors.ink} fill={colors.ink} strokeWidth={2.5} />}
        <FittedText variant="small" color={colors.ink} style={{ fontSize: 12, lineHeight: 18, fontWeight: '800' }}>
          {rating ?? 'Novo'}
        </FittedText>
      </View>
      <AppText
        variant="small"
        center
        numberOfLines={1}
        color={colors.white}
        style={{ alignSelf: 'stretch', marginTop: 5, fontWeight: '700' }}
      >
        {pro.name?.split(' ')[0]}
      </AppText>
    </Pressable>
  );
}

function NoFavorites() {
  // On small phones the title takes two lines, with no room for the heart beside it.
  const small = useWindowDimensions().width < 360;
  const hare = small ? 92 : 108;
  return (
    <Sticker
      shadow={false}
      contentStyle={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.md,
        paddingLeft: spacing.lg,
        paddingRight: spacing.sm,
      }}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText variant="h3" style={{ flexShrink: 1 }}>
            Gostou de alguém?
          </AppText>
          {!small && <Heart size={18} color={colors.ink} fill={HEART_COLOR} strokeWidth={2.25} />}
        </View>
        <AppText variant="small" color={colors.muted}>
          Toque no coração do perfil para encontrar essa pessoa aqui depois.
        </AppText>
      </View>
      <Image source={require('../../../../assets/images/hare-hello.png')} style={{ width: hare, height: hare }} contentFit="contain" />
    </Sticker>
  );
}
