import { Star, User } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, IconTile, KeptBadge, ListCard } from '@/components';
import { clientNewHint, type ProfileRating } from '@/features/professionals/components/ProfileStats';
import { formatRating } from '@/lib/format';
import { colors, spacing } from '@/theme';

function NumberColumn({ value, label, first, star }: { value: string; label: string; first?: boolean; star?: boolean }) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        gap: 2,
        paddingVertical: spacing.md,
        paddingHorizontal: 4,
        borderLeftWidth: first ? 0 : 2,
        borderColor: colors.purpleSoft,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {star && <Star size={18} color={colors.ink} fill={colors.yellow} strokeWidth={2} />}
        <AppText variant="h2">{value}</AppText>
      </View>
      <AppText variant="small" color={colors.muted} center>
        {label}
      </AppText>
    </View>
  );
}

const notes = (count: number) => `${count} ${count === 1 ? 'nota' : 'notas'}`;

function ratingColumn(r: ProfileRating) {
  return r.average == null
    ? { value: 'Novo', label: r.as === 'CLIENT' ? clientNewHint(r.count) : 'ainda sem notas' }
    : { value: formatRating(r.average), label: notes(r.count), star: true };
}

interface ProfileNumbersProps {
  /** Null for who is only a client. */
  work: ProfileRating | null;
  client: ProfileRating;
  /** Services finished, for a professional. */
  done: number;
  since: string | null;
}

/** My numbers side by side. A professional has their work on the first line and the rating as a client under it. */
export function ProfileNumbers({ work, client, done, since }: ProfileNumbersProps) {
  return (
    <ListCard>
      <View style={{ flexDirection: 'row' }}>
        <NumberColumn {...ratingColumn(work ?? client)} first />
        {work && <NumberColumn value={String(done)} label={done === 1 ? 'serviço feito' : 'serviços feitos'} />}
        {since && <NumberColumn value={String(new Date(since).getFullYear())} label="no Lebre desde" />}
      </View>
      {(work ?? client).kept != null && (
        <View style={{ paddingVertical: spacing.md, paddingHorizontal: spacing.lg }}>
          <KeptBadge percent={(work ?? client).kept} />
        </View>
      )}
      {work && (
        <View style={{ gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <IconTile icon={User} color={colors.category.lilac} size={40} />
            <View style={{ flex: 1 }}>
              <AppText variant="h3">Como cliente</AppText>
              <AppText variant="small" color={colors.muted}>
                {client.average == null ? client.newHint : notes(client.count)}
              </AppText>
            </View>
            {client.average == null ? (
              <Badge label="Novo" color={colors.purpleSoft} />
            ) : (
              <AppText variant="h2">{formatRating(client.average)}</AppText>
            )}
          </View>
          <KeptBadge percent={client.kept} />
        </View>
      )}
    </ListCard>
  );
}
