import type { FavoriteProfessional } from '@lebre/shared';
import { initials } from '@lebre/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText, avatarTint, IconTile, PAGE_MARGIN, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { border, categoryStyle, colors, spacing } from '@/theme';

const WIDTH = 158;
const PHOTO = 92;

interface ProfessionalTileProps {
  pro: FavoriteProfessional;
  category?: { name: string; slug: string };
}

/** A professional as an upright card: photo (or initials), first and last name, and stars. */
function ProfessionalTile({ pro, category }: ProfessionalTileProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // Same rule as the profile: no review yet means "Novo no Lebre" instead of a rating.
  const isNew = pro.rating === null || pro.ratingCount === 0;
  return (
    <Pressable
      onPress={() => router.push(`/professionals/${pro.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${pro.name}`}
      style={({ pressed }) => ({ width: WIDTH, opacity: pressed ? 0.8 : 1 })}
    >
      <Sticker shadow={false} rounded={20}>
        <View
          style={{
            height: PHOTO,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: avatarTint(pro.name),
            borderBottomWidth: border.width,
            borderColor: border.color,
          }}
        >
          {pro.photoUrl && failedUrl !== pro.photoUrl ? (
            <Image
              source={{ uri: pro.photoUrl }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              onError={() => setFailedUrl(pro.photoUrl)}
            />
          ) : (
            <AppText variant="h1">{initials(pro.name)}</AppText>
          )}
          {category && (
            <View style={{ position: 'absolute', top: spacing.sm, right: spacing.sm }}>
              <IconTile {...categoryStyle(category.slug)} size={32} />
            </View>
          )}
        </View>
        <View style={{ padding: spacing.md, gap: 3 }}>
          <AppText variant="h3" numberOfLines={1}>
            {pro.name}
          </AppText>
          {category && (
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {category.name}
            </AppText>
          )}
          {isNew ? (
            <AppText variant="small" color={colors.purpleDark} numberOfLines={1} style={{ fontWeight: '700' }}>
              Novo no Lebre
            </AppText>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Star size={15} color={colors.ink} fill={colors.yellow} strokeWidth={2} />
              <AppText variant="small" numberOfLines={1} style={{ flex: 1, fontWeight: '800' }}>
                {formatRating(pro.rating!)}{' '}
                <AppText variant="small" color={colors.muted}>
                  ({pro.ratingCount})
                </AppText>
              </AppText>
            </View>
          )}
        </View>
      </Sticker>
    </Pressable>
  );
}

/** Professionals side by side, from edge to edge of a `TabPage`, scrolling sideways. */
export function ProfessionalStrip({ pros, category }: { pros: FavoriteProfessional[]; category?: ProfessionalTileProps['category'] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -PAGE_MARGIN }}
      contentContainerStyle={{ paddingHorizontal: PAGE_MARGIN, gap: spacing.md }}
    >
      {pros.map((p) => (
        <ProfessionalTile key={p.id} pro={p} category={category} />
      ))}
    </ScrollView>
  );
}
