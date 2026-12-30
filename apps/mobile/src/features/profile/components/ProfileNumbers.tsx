import { CLIENT_RATING_MIN_REVIEWS } from '@lebre/shared';
import { Star, User, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, KeptBadge, Sticker } from '@/components';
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
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.purpleLight,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={19} color={colors.ink} strokeWidth={2.4} />
    </View>
  );
}

function NumberColumn({ value, label, first }: { value: string; label: string; first?: boolean }) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 4,
        borderLeftWidth: first ? 0 : 2,
        borderColor: colors.gridLine,
      }}
    >
      <AppText variant="h2">{value}</AppText>
      <AppText variant="small" color={colors.muted} center style={{ fontSize: 13 }}>
        {label}
      </AppText>
    </View>
  );
}

interface ProfileNumbersProps {
  /** Works on Lebre: the services are the ones they did, not hired. */
  professional: boolean;
  /** Services finished. Null leaves the card out. */
  done: number | null;
  /** Services kept, out of 100. Null, below 5 services, leaves the card out. */
  kept: number | null;
  since: string | null;
}

/** The numbers of a profile, up to three side by side in one card. The rating is on the photo (`ProfileCard`). */
export function ProfileNumbers({ professional, done, kept, since }: ProfileNumbersProps) {
  const one = done === 1;
  const doneLabel = professional ? (one ? 'serviço feito' : 'serviços feitos') : one ? 'contratado' : 'contratados';
  const columns = [
    done != null && { value: String(done), label: doneLabel },
    kept != null && { value: `${kept}%`, label: 'cumpridos' },
    since && { value: String(new Date(since).getFullYear()), label: 'no Lebre desde' },
  ].filter((c) => !!c);
  return (
    <Sticker shadow={false} rounded={18} contentStyle={{ flexDirection: 'row' }}>
      {columns.map((c, i) => (
        <NumberColumn key={c.label} {...c} first={!i} />
      ))}
    </Sticker>
  );
}

/** Below the minimum of ratings the average as a client does not show: what is missing for it. */
function missingHint(count: number, mine?: boolean) {
  if (count === 0) return mine ? `Sua média aparece com notas de ${CLIENT_RATING_MIN_REVIEWS} pessoas` : 'ainda sem notas';
  // The same person rating again does not bring the average closer, so it says people.
  const missing = CLIENT_RATING_MIN_REVIEWS - count;
  return missing === 1 ? 'Falta a nota de mais 1 pessoa para a média' : `Faltam notas de mais ${missing} pessoas para a média`;
}

/** The rating of a professional for the services they hired, apart from the one for their work, with what they kept of them. */
export function AsClientCard({ rating, mine }: { rating: ProfileRating; mine?: boolean }) {
  const { average, count, kept } = rating;
  return (
    <Sticker shadow={false} contentStyle={{ padding: 14, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Circle icon={User} />
        <View style={{ flex: 1 }}>
          <AppText variant="h3">Como cliente</AppText>
          <AppText variant="small" color={colors.muted}>
            {average == null ? missingHint(count, mine) : `${count} ${count === 1 ? 'nota' : 'notas'}`}
          </AppText>
        </View>
        {average == null ? <Badge label="Novo" color={colors.purpleSoft} /> : <AppText variant="h2">{formatRating(average)}</AppText>}
      </View>
      <KeptBadge percent={kept} />
    </Sticker>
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
      {average != null && <Star size={14} color={colors.ink} fill={colors.yellow} strokeWidth={2} />}
      <AppText variant="small" color={colors.muted}>
        {average == null ? 'novo no Lebre' : `${formatRating(average)} (${count} ${count === 1 ? 'nota' : 'notas'})`}
        {kept != null && `, ${kept}% cumpridos`}
      </AppText>
    </View>
  );
}

/** For who is only a client, whose rating is already on the photo: how it works, or what is missing for it. */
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
