import { cityLabel, type ProfessionalNameResult } from '@lebre/shared';
import { router } from 'expo-router';
import { MapPin, Star } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { categoryStyle, colors, radius, spacing } from '@/theme';

/**
 * A professional found by name on the home screen. Name, then the city served (never an address) with the
 * rating at the end of that line, then the categories as colored tags with icon and name: they take the width of
 * the card, and 2 or 3 tags wrap onto a second line when they do not fit.
 */
export function ProfessionalResultCard({ pro }: { pro: ProfessionalNameResult }) {
  // Same rule as the profile: no review yet means "Novo" instead of a rating.
  const isNew = pro.rating === null || pro.ratingCount === 0;
  return (
    <Pressable
      onPress={() => router.push(`/professionals/${pro.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${pro.name}`}
    >
      <Sticker contentStyle={{ padding: spacing.md, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <Avatar name={pro.name} photoUrl={pro.photoUrl} size={56} />
        <View style={{ flex: 1, gap: 6 }}>
          <AppText variant="h3" numberOfLines={1}>
            {pro.name}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: -2 }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MapPin size={13} color={colors.muted} strokeWidth={2.5} />
              <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                {cityLabel(pro.city, pro.state)}
              </AppText>
            </View>
            {isNew ? (
              <View
                style={{
                  backgroundColor: colors.category.mint,
                  borderWidth: 2,
                  borderColor: colors.ink,
                  borderRadius: radius.pill,
                  paddingHorizontal: 8,
                  paddingVertical: 1,
                }}
              >
                <AppText variant="small" style={{ fontWeight: '800', fontSize: 12 }}>
                  Novo
                </AppText>
              </View>
            ) : (
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                accessibilityLabel={`Nota ${formatRating(pro.rating!)}, ${pro.ratingCount} avaliações`}
              >
                <Star size={15} color={colors.ink} fill={colors.yellow} strokeWidth={2} />
                <AppText variant="small" style={{ fontWeight: '800' }}>
                  {formatRating(pro.rating!)}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  ({pro.ratingCount})
                </AppText>
              </View>
            )}
          </View>
          {pro.categories.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {pro.categories.slice(0, 3).map((c) => {
                const { icon: Icon, color } = categoryStyle(c.slug);
                return (
                  <View
                    key={c.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: color,
                      borderWidth: 2,
                      borderColor: colors.ink,
                      borderRadius: radius.pill,
                      paddingLeft: 6,
                      paddingRight: 9,
                      paddingVertical: 2,
                      maxWidth: '100%',
                    }}
                  >
                    <Icon size={13} color={colors.ink} strokeWidth={2.5} />
                    <AppText variant="small" numberOfLines={1} style={{ fontWeight: '700', fontSize: 12, flexShrink: 1 }}>
                      {c.name}
                    </AppText>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </Sticker>
    </Pressable>
  );
}
