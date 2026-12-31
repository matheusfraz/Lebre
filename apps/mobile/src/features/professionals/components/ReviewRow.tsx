import type { ReviewItem } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, Handshake, Star } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Badge, FittedText } from '@/components';
import { isDeleted, personName, timeAgo } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** Five stars, the first ones filled. */
export function Stars({
  value,
  size,
  color = colors.star,
  empty = colors.gridLine,
}: {
  value: number;
  size: number;
  color?: string;
  empty?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessible accessibilityLabel={`${value} de 5 estrelas`}>
      {Array.from({ length: 5 }, (_, s) => (
        <Star key={s} size={size} color={s < value ? color : empty} fill={s < value ? color : empty} strokeWidth={2} />
      ))}
    </View>
  );
}

/**
 * Someone's latest review, as a line of the card of reviews, with how many services the two had together when they came back. Tapping its author opens their profile: the professional profile when they work on Lebre,
 * otherwise the client profile. A deleted account shows as "Conta excluída" and does not open.
 */
export function ReviewRow({ review: r }: { review: ReviewItem }) {
  const { author } = r;
  const gone = isDeleted(author);
  const canOpen = !!author.id && !!author.name && !gone;

  const who = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Avatar name={author.name} photoUrl={author.photoUrl} size={40} round deleted={gone} />
      {/* Beside a long name, or on a narrow phone, the stars go under it. */}
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, rowGap: 4 }}>
        <View style={{ flexGrow: 1, maxWidth: '100%' }}>
          <FittedText variant="h3" numberOfLines={1} color={gone ? colors.muted : undefined}>
            {personName(author, 'Usuário do Lebre')}
          </FittedText>
          <AppText variant="small" color={colors.muted}>
            {timeAgo(r.createdAt)}
          </AppText>
        </View>
        <Stars value={r.stars} size={15} />
      </View>
      {canOpen && <ChevronRight size={18} color={colors.ink} strokeWidth={2.5} />}
    </View>
  );

  return (
    <View style={{ padding: spacing.lg, gap: spacing.sm }}>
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
          accessibilityLabel={`${r.stars} de 5 estrelas. Ver o perfil de ${author.name}`}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          {who}
        </Pressable>
      ) : (
        who
      )}
      {r.services > 1 && <Badge label={`${r.services} serviços juntos`} color={colors.purpleSoft} icon={Handshake} />}
      {r.comment && <AppText>{r.comment}</AppText>}
    </View>
  );
}
