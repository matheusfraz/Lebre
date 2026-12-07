import type { ReviewItem } from '@lebre/shared';
import { Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { timeAgo } from '@/lib/format';
import { colors, spacing } from '@/theme';

export function ReviewCard({ review: r }: { review: ReviewItem }) {
  return (
    <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <AppText variant="h3">{r.author.name ?? 'Usuário do Lebre'}</AppText>
        <AppText variant="small" color={colors.muted}>
          {timeAgo(r.createdAt)}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {Array.from({ length: 5 }, (_, s) => (
          <Star key={s} size={16} color={colors.ink} fill={s < r.stars ? colors.yellow : colors.white} strokeWidth={2} />
        ))}
      </View>
      {r.comment && <AppText>{r.comment}</AppText>}
    </Sticker>
  );
}
