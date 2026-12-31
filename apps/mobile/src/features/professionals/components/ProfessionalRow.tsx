import type { ProfessionalSearchResult } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, Star } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, FittedText } from '@/components';
import { formatRating } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

/** A professional as a line of a `ListCard`: photo, name, then the category with the stars at the end of that line. In a list of one category it is left out. */
export function ProfessionalRow({ pro, category }: { pro: ProfessionalSearchResult; category?: string }) {
  // Same rule as the profile: no review yet means "Novo" instead of a rating.
  const isNew = pro.rating === null || pro.ratingCount === 0;
  const stars = isNew ? 'novo no Lebre' : `nota ${formatRating(pro.rating!)}, ${pro.ratingCount} avaliações`;
  return (
    <Pressable
      onPress={() => router.push(`/professionals/${pro.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${pro.name}, ${stars}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingLeft: 14,
        paddingRight: spacing.md,
        backgroundColor: pressed ? colors.lavender : 'transparent',
      })}
    >
      <Avatar name={pro.name} photoUrl={pro.photoUrl} size={48} round tint={colors.purpleLight} />
      <View style={{ flex: 1 }}>
        <AppText variant="h3" numberOfLines={1}>
          {pro.name}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {category && (
            <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
              {category}
            </AppText>
          )}
          {isNew ? (
            <View
              style={{
                backgroundColor: colors.category.mint,
                borderRadius: radius.pill,
                paddingHorizontal: 8,
                paddingVertical: 1,
              }}
            >
              <FittedText variant="small" style={{ fontWeight: '800', fontSize: 12 }}>
                Novo
              </FittedText>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Star size={16} color={colors.star} fill={colors.star} strokeWidth={2} />
              <FittedText variant="small" style={{ fontWeight: '800' }}>
                {formatRating(pro.rating!)}
              </FittedText>
              <AppText variant="small" color={colors.muted}>
                ({pro.ratingCount})
              </AppText>
            </View>
          )}
        </View>
      </View>
      <ChevronRight size={20} color={colors.ink} strokeWidth={2.5} />
    </Pressable>
  );
}
