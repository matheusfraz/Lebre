import { Pressable } from 'react-native';
import { colors, radius } from '@/theme';
import { FittedText } from './FittedText';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}

/** Selectable pill (urgency, filters, order type). */
export function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      style={{
        borderWidth: 2.5,
        borderColor: colors.ink,
        borderRadius: radius.pill,
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: selected ? colors.purple : colors.white,
      }}
    >
      <FittedText variant="small" color={selected ? colors.white : colors.ink} style={{ fontWeight: '800', textAlign: 'center' }}>
        {label}
      </FittedText>
    </Pressable>
  );
}
