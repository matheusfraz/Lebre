import { Pressable, View } from 'react-native';
import { colors } from '@/theme';
import { AppText } from './AppText';

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText variant="h2">{title}</AppText>
      {action && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="link">
          <AppText color={colors.purple} style={{ fontWeight: '700', textDecorationLine: 'underline' }}>
            {action}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}
