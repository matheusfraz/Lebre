import type { ReviewItem } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, Star } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Sticker } from '@/components';
import { isDeleted, personName, timeAgo } from '@/lib/format';
import { colors, spacing } from '@/theme';

/**
 * A review. Tapping its author opens their profile: the professional profile when they work on Lebre,
 * otherwise the client profile. A deleted account shows as "Conta excluída" and does not open.
 */
export function ReviewCard({ review: r }: { review: ReviewItem }) {
  const { author } = r;
  const gone = isDeleted(author);
  const canOpen = !!author.id && !!author.name && !gone;

  const who = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Avatar name={author.name} photoUrl={author.photoUrl} size={40} round deleted={gone} />
      <View style={{ flex: 1 }}>
        <AppText variant="h3" numberOfLines={1} color={gone ? colors.muted : undefined}>
          {personName(author, 'Usuário do Lebre')}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          {timeAgo(r.createdAt)}
        </AppText>
      </View>
      {canOpen && <ChevronRight size={20} color={colors.ink} strokeWidth={2.5} />}
    </View>
  );

  return (
    <Sticker shadow={false} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
      {canOpen ? (
        <Pressable
          onPress={() =>
            router.push(
              author.isProfessional
                ? { pathname: '/professionals/[id]', params: { id: author.id } }
                : { pathname: '/users/[id]', params: { id: author.id } },
            )
          }
          accessibilityRole="button"
          accessibilityLabel={`Ver o perfil de ${author.name}`}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          {who}
        </Pressable>
      ) : (
        who
      )}
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {Array.from({ length: 5 }, (_, s) => (
          <Star key={s} size={16} color={colors.ink} fill={s < r.stars ? colors.yellow : colors.white} strokeWidth={2} />
        ))}
      </View>
      {r.comment && <AppText>{r.comment}</AppText>}
    </Sticker>
  );
}
