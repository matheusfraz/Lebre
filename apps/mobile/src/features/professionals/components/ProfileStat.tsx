import { AppText, Sticker } from '@/components';
import { colors, spacing } from '@/theme';

/** One number of the profile (rating, services, since), side by side with the others. */
export function ProfileStat({ value, label }: { value: string; label: string }) {
  return (
    <Sticker style={{ flex: 1 }} contentStyle={{ paddingVertical: spacing.md, alignItems: 'center' }}>
      <AppText variant="h2">{value}</AppText>
      <AppText variant="small" color={colors.muted} center numberOfLines={1}>
        {label}
      </AppText>
    </Sticker>
  );
}
