import type { FavoriteProfessional } from '@lebre/shared';
import { router } from 'expo-router';
import { MapPin, Star } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Badge, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { colors, spacing } from '@/theme';

interface ProfessionalCardProps {
  pro: FavoriteProfessional;
  category?: string;
  /** City served, under the name: the search by name shows professionals from every city. */
  city?: string;
  /** Line under the rating, such as the category icons of the search by name. */
  footer?: ReactNode;
}

export function ProfessionalCard({ pro, category, city, footer }: ProfessionalCardProps) {
  return (
    <Pressable
      onPress={() => router.push(`/professionals/${pro.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${pro.name}`}
    >
      <Sticker contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
        <Avatar name={pro.name} photoUrl={pro.photoUrl} size={64} />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="h3" numberOfLines={1}>
            {pro.name}
          </AppText>
          {city && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MapPin size={14} color={colors.muted} strokeWidth={2.5} />
              <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                {city}
              </AppText>
            </View>
          )}
          {category && (
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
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
          {footer && <View style={{ marginTop: 4 }}>{footer}</View>}
        </View>
      </Sticker>
    </Pressable>
  );
}
