import { Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** One number of the profile (rating, services, since), side by side with the others. */
export function ProfileStat({ value, label, detail, star }: { value: string; label: string; detail?: string; star?: boolean }) {
  return (
    <Sticker style={{ flex: 1 }} contentStyle={{ paddingVertical: spacing.md, paddingHorizontal: spacing.sm, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {star && <Star size={18} color={colors.ink} fill={colors.yellow} strokeWidth={2.5} />}
        <AppText variant="h2">{value}</AppText>
      </View>
      <AppText variant="small" center numberOfLines={1} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
      {detail && (
        <AppText variant="small" color={colors.muted} center numberOfLines={1}>
          {detail}
        </AppText>
      )}
    </Sticker>
  );
}

/**
 * A rating on the profile: "como profissional" or "como cliente". `average` null means too few ratings
 * to show one (professionals: none yet; clients: fewer than 3), and the stat says "Novo no Lebre".
 */
export function RatingStat({ label, average, count }: { label: string; average: number | null; count: number }) {
  if (average == null) return <ProfileStat value="Novo" label={label} detail="no Lebre" />;
  return <ProfileStat star value={formatRating(average)} label={label} detail={`${count} ${count === 1 ? 'nota' : 'notas'}`} />;
}
