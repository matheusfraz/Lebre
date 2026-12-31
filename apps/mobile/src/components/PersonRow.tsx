import { BadgeCheck, Star } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { formatRating } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Avatar } from './Avatar';

interface PersonRowProps {
  name: string;
  photoUrl?: string | null;
  deleted?: boolean;
  verified?: boolean;
  /** Stars and how many. `null`: none yet. Left out where the rating is not known. */
  rating?: { average: number; count: number } | null;
  /** At the end, such as the price. */
  value?: string;
  /** Opens the profile. */
  onPress?: () => void;
}

/** Who is on the other side of an order: photo, name, stars, the way to the profile and the price. */
export function PersonRow({ name, photoUrl, deleted, verified, rating, value, onPress }: PersonRowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `Ver perfil de ${name}` : undefined}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar name={name} photoUrl={photoUrl} size={48} round deleted={deleted} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <AppText variant="h3" numberOfLines={1} style={{ flexShrink: 1 }} color={deleted ? colors.muted : undefined}>
                {name}
              </AppText>
              {verified && <BadgeCheck size={18} color={colors.white} fill={colors.purple} strokeWidth={2} />}
            </View>
            {value && (
              <AppText variant="h2" color={colors.purple}>
                {value}
              </AppText>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm }}>
            {rating && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Star size={14} color={colors.star} fill={colors.star} strokeWidth={2} />
                <AppText variant="small" style={{ fontWeight: '800' }}>
                  {formatRating(rating.average)}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  ({rating.count})
                </AppText>
              </View>
            )}
            {rating === null && (
              <AppText variant="small" color={colors.muted}>
                Novo no Lebre
              </AppText>
            )}
            {onPress && (
              <AppText variant="small" color={colors.purpleDark} style={{ fontWeight: '700' }}>
                Ver perfil
              </AppText>
            )}
          </View>
        </View>
      </View>
    </Pressable>
  );
}
