import type { FavoriteProfessional } from '@lebre/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Heart, WifiOff } from 'lucide-react-native';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { AppText, Avatar, GridBackground, Hint, Loading, PAGE_MARGIN, SectionHeader, Sticker } from '@/components';
import { useFavorites } from '@/features/professionals/api';
import { border, colors, pageStyles, spacing } from '@/theme';

const PERSON_WIDTH = 76;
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
    <Sticker shadow={false} color={colors.purple} contentStyle={{ paddingVertical: spacing.lg, gap: 14 }}>
      <GridBackground cell={32} color={colors.purple} line={pageStyles.home.gridLine} />
      <AppText variant="h3" color={colors.white} style={{ paddingHorizontal: spacing.lg }}>
        Chame quem você já gostou
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.md, gap }}>
        {pros.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => router.push(`/professionals/${p.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Ver perfil de ${p.name}`}
            style={({ pressed }) => ({ width: PERSON_WIDTH, alignItems: 'center', gap: spacing.sm, opacity: pressed ? 0.7 : 1 })}
          >
            <Avatar name={p.name} photoUrl={p.photoUrl} size={66} round tint={colors.white} />
            <AppText variant="small" center numberOfLines={1} color={colors.white} style={{ alignSelf: 'stretch', fontWeight: '700' }}>
              {p.name?.split(' ')[0]}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </Sticker>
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
          {!small && <Heart size={18} color={colors.ink} fill={colors.danger} strokeWidth={2.25} />}
        </View>
        <AppText variant="small" color={colors.muted}>
          Toque no coração do perfil para encontrar essa pessoa aqui depois.
        </AppText>
      </View>
      <Image source={require('../../../../assets/images/hare-hello.png')} style={{ width: hare, height: hare }} contentFit="contain" />
    </Sticker>
  );
}
