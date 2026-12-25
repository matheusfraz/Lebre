import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { colors, radius } from '@/theme';
import { FittedText } from './FittedText';

interface ChipProps {
  label: string;
  icon?: LucideIcon;
  selected?: boolean;
  onPress?: () => void;
}

/** Selectable pill (filters, order type, start time). */
export function Chip({ label, icon: Icon, selected, onPress }: ChipProps) {
  const ink = selected ? colors.white : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderWidth: 2.5,
        borderColor: colors.ink,
        borderRadius: radius.pill,
        paddingLeft: Icon ? 12 : 16,
        paddingRight: Icon ? 14 : 16,
        paddingVertical: 10,
        backgroundColor: selected ? colors.purple : colors.white,
      }}
    >
      {Icon && <Icon size={17} color={ink} strokeWidth={2.5} />}
      <FittedText variant="small" color={ink} style={{ fontWeight: '800', textAlign: 'center' }}>
        {label}
      </FittedText>
    </Pressable>
  );
}
