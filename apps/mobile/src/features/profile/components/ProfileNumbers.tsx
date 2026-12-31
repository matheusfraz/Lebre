import { CLIENT_RATING_MIN_REVIEWS } from '@lebre/shared';
import { Star, User, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, KeptBadge, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { colors, spacing } from '@/theme';

export interface ProfileRating {
  /** Null while there are too few ratings to show one: "Novo". */
  average: number | null;
  /** How many people rated: each one counts once. */
  count: number;
  /** Services kept, out of 100. Null below 5 services. */
  kept: number | null;
}

/** An icon in the lilac circle of the categories of the home screen. */
function Circle({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.purpleLight,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={19} color={colors.ink} strokeWidth={2.4} />
    </View>
  );
}

/** Below the minimum of ratings the average as a client does not show: what is missing for it. */
function missingHint(count: number, mine?: boolean) {
  if (count === 0) return mine ? `Sua média aparece com notas de ${CLIENT_RATING_MIN_REVIEWS} pessoas` : 'ainda sem notas';
  // The same person rating again does not bring the average closer, so it says people.
  const missing = CLIENT_RATING_MIN_REVIEWS - count;
  return missing === 1 ? 'Falta a nota de mais 1 pessoa para a média' : `Faltam notas de mais ${missing} pessoas para a média`;
}

/** The rating of a professional for the services they hired, apart from the one for their work: the last line of the card of reviews. */
export function AsClientRow({ rating }: { rating: ProfileRating }) {
  const { average, count, kept } = rating;
  return (
    <View style={{ padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Circle icon={User} />
        <View style={{ flex: 1 }}>
          <AppText variant="h3">Como cliente</AppText>
          <AppText variant="small" color={colors.muted}>
            {average == null ? missingHint(count, true) : `${count} ${count === 1 ? 'nota' : 'notas'}`}
          </AppText>
        </View>
        {average != null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Star size={17} color={colors.star} fill={colors.star} />
            <AppText variant="h2">{formatRating(average)}</AppText>
          </View>
        )}
      </View>
      <KeptBadge percent={kept} />
    </View>
  );
}

/** The same on the profile of someone else, in one line at the end: what matters there is their work. */
export function AsClientLine({ rating }: { rating: ProfileRating }) {
  const { average, count, kept } = rating;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
      <AppText variant="small" color={colors.muted}>
        Como cliente:
      </AppText>
      {average != null && <Star size={14} color={colors.star} fill={colors.star} strokeWidth={2} />}
      <AppText variant="small" color={colors.muted}>
        {average == null ? 'novo no Lebre' : `${formatRating(average)} (${count} ${count === 1 ? 'nota' : 'notas'})`}
        {kept != null && `, ${kept}% cumpridos`}
      </AppText>
    </View>
  );
}

/** For who is only a client, whose rating is already on the first card: how it works, or what is missing for it. */
export function ClientRatingNote({ rating, mine }: { rating: ProfileRating; mine?: boolean }) {
  return (
    <Sticker shadow={false} contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: 14 }}>
      <Circle icon={User} />
      <View style={{ flex: 1 }}>
        <AppText variant="h3">{mine ? 'Sua nota como cliente' : 'Nota como cliente'}</AppText>
        <AppText variant="small" color={colors.muted}>
          {rating.average == null
            ? missingHint(rating.count, mine)
            : mine
              ? 'Os profissionais veem antes de mandar um orçamento'
              : 'Os profissionais dão só estrelas, depois de cada serviço'}
        </AppText>
      </View>
    </Sticker>
  );
}
