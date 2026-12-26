import { View } from 'react-native';
import { colors, spacing } from '@/theme';

/** The dashed line between the parts of a service card. Drawn dash by dash: iPhone does not draw a dashed border on one side only. */
export function Perforation() {
  return (
    <View style={{ flexDirection: 'row', gap: 5, height: 2.5, marginHorizontal: spacing.lg, overflow: 'hidden' }}>
      {Array.from({ length: 60 }, (_, i) => (
        <View key={i} style={{ width: 8, flexShrink: 0, backgroundColor: colors.purpleLight }} />
      ))}
    </View>
  );
}
