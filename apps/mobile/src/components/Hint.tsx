import type { LucideIcon } from 'lucide-react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Sticker } from './Sticker';

/** In place of a list that is still empty. */
export function Hint({ icon: Icon, color, text }: { icon: LucideIcon; color: string; text: string }) {
  return (
    <Sticker shadow={false} contentStyle={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Icon size={22} color={color} strokeWidth={2.5} />
      <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
        {text}
      </AppText>
    </Sticker>
  );
}
