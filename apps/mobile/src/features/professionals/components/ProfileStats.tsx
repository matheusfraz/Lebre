import { CLIENT_RATING_MIN_REVIEWS } from '@lebre/shared';
import { Sparkles, Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { border, colors, radius, spacing } from '@/theme';

export interface ProfileRating {
  /** "Como profissional" or "Como cliente". */
  label: string;
  /** Null while there are too few ratings to show one: the row says "Novo no Lebre". */
  average: number | null;
  count: number;
  /** Why there is no average yet, under the label. */
  newHint: string;
}

/** Hint under the label of the rating as a client, which shows only from a minimum of ratings. */
export const clientNewHint = (count: number) =>
  count === 0 ? 'ainda sem notas' : `${count} de ${CLIENT_RATING_MIN_REVIEWS} notas para a média`;

/**
 * One rating as a full-width row: icon tile, label with the count under it, the average on the right.
 * A row (not a column per rating) keeps every label whole on narrow phones.
 */
function RatingRow({ rating, first }: { rating: ProfileRating; first: boolean }) {
  const isNew = rating.average == null;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
        borderTopWidth: first ? 0 : border.width,
        borderColor: border.color,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: radius.sm,
          borderWidth: 2,
          borderColor: colors.ink,
          backgroundColor: isNew ? colors.category.lilac : colors.yellow,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {isNew ? (
          <Sparkles size={22} color={colors.ink} strokeWidth={2.5} />
        ) : (
          <Star size={22} color={colors.ink} fill={colors.white} strokeWidth={2.5} />
        )}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="h3">{rating.label}</AppText>
        <AppText variant="small" color={colors.muted}>
          {isNew ? rating.newHint : `${rating.count} ${rating.count === 1 ? 'nota' : 'notas'}`}
        </AppText>
      </View>

      {isNew ? (
        <Badge label="Novo" color={colors.purpleSoft} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 2 }}>
          <AppText variant="h1">{formatRating(rating.average!)}</AppText>
          <AppText variant="small" color={colors.muted} style={{ fontWeight: '700' }}>
            /5
          </AppText>
        </View>
      )}
    </View>
  );
}

/**
 * The ratings of a profile, one row each (a professional has two: for their work and as a client),
 * with the facts under them ("312 serviços feitos · no Lebre desde 2025").
 */
export function ProfileStats({ ratings, facts }: { ratings: ProfileRating[]; facts: string[] }) {
  return (
    <Sticker>
      {ratings.map((r, i) => (
        <RatingRow key={r.label} rating={r} first={i === 0} />
      ))}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          columnGap: spacing.sm,
          rowGap: 2,
          borderTopWidth: border.width,
          borderColor: border.color,
          backgroundColor: colors.yellowSoft,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
        }}
      >
        {facts.map((f, i) => (
          <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            {i > 0 && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.ink }} />}
            <AppText variant="small" style={{ fontWeight: '700' }}>
              {f}
            </AppText>
          </View>
        ))}
      </View>
    </Sticker>
  );
}
