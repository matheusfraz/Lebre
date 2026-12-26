import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { FittedText } from './FittedText';

interface SectionHeaderProps {
  title: string;
  /** What is under it, in gray at the end of the line ("3 pedidos"). */
  count?: string;
  /** Link at the end of the line ("Ver todos"), with an icon before it if there is one. */
  action?: string;
  actionIcon?: LucideIcon;
  onAction?: () => void;
}

export function SectionHeader({ title, count, action, actionIcon: Icon, onAction }: SectionHeaderProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm }}>
      <AppText variant="h2" style={{ flex: 1 }}>
        {title}
      </AppText>
      {count && <AppText color={colors.muted}>{count}</AppText>}
      {action && (
        <Pressable
          onPress={onAction}
          hitSlop={12}
          accessibilityRole="link"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}
        >
          {Icon && <Icon size={17} color={colors.purpleDark} strokeWidth={3} />}
          <FittedText variant="label" color={colors.purpleDark}>
            {action}
          </FittedText>
        </Pressable>
      )}
    </View>
  );
}
