import { Pressable, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { FittedText } from './FittedText';

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <AppText variant="h2" style={{ flex: 1 }}>
        {title}
      </AppText>
      {action && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="link">
          <FittedText color={colors.purple} style={{ fontWeight: '700', textDecorationLine: 'underline' }}>
            {action}
          </FittedText>
        </Pressable>
      )}
    </View>
  );
}
