import { View } from 'react-native';
import { colors } from '@/theme';

/** How many places are taken, one bar for each: quotes of an order, services of a plan. */
export function SlotsBar({ filled, total }: { filled: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < filled ? colors.purple : colors.gridLine }} />
      ))}
    </View>
  );
}
