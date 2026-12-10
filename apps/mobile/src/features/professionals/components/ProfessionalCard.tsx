import type { FavoriteProfessional } from '@lebre/shared';
import { router } from 'expo-router';
import { Star } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Badge, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { colors, spacing } from '@/theme';

export function ProfessionalCard({ pro, category }: { pro: FavoriteProfessional; category?: string }) {
  return (
    <Pressable onPress={() => router.push(`/professionals/${pro.id}`)} accessibilityRole="button" accessibilityLabel={`Ver perfil de ${pro.name}`}>
      <Sticker contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
        <Avatar name={pro.name} photoUrl={pro.photoUrl} size={64} />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="h3" numberOfLines={1}>
            {pro.name}
          </AppText>
          {category && (
            <AppText variant="small" color={colors.muted}>
              {category}
            </AppText>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            {pro.rating !== null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Star size={15} color={colors.ink} fill={colors.yellow} strokeWidth={2} />
                <AppText variant="small" style={{ fontWeight: '800' }}>
                  {formatRating(pro.rating)}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  ({pro.ratingCount})
                </AppText>
              </View>
            ) : (
              <Badge label="Novo no Lebre" color={colors.category.mint} />
            )}
          </View>
        </View>
      </Sticker>
    </Pressable>
  );
}
