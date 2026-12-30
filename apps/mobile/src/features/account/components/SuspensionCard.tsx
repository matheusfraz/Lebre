import type { AccountSuspension } from '@lebre/shared';
import { Lock } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { colors, spacing } from '@/theme';
import { lastDay } from '../api';

/** Says that the account is suspended, until when and why. `text`: what it means on this page. */
export function SuspensionCard({ suspension, text }: { suspension: AccountSuspension; text: string }) {
  return (
    <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Lock size={22} color={colors.ink} strokeWidth={2.75} />
        <AppText variant="h3" style={{ flex: 1 }}>
          Conta suspensa até {lastDay(suspension.endsAt)}
        </AppText>
      </View>
      <AppText>{text}</AppText>
      <AppText variant="small">Motivo: {suspension.reason}</AppText>
    </Sticker>
  );
}
