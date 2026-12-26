import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components';
import { formatClock, formatDay, weekdayOf } from '@/lib/format';
import { border, colors, radius, spacing } from '@/theme';

interface StartOptionsProps {
  starts: string[];
  picked?: string;
  /** Without it they only show. */
  onPick?: (start: string) => void;
  disabled?: boolean;
}

const RADIO = 22;

/** The days and hours of a quote that offers more than one, for the client to pick: a line for each. */
export function StartOptions({ starts, picked, onPick, disabled }: StartOptionsProps) {
  return (
    <View style={{ gap: 10 }}>
      <AppText variant="label">{onPick ? 'Escolha o dia e a hora' : 'Dias e horas oferecidos'}</AppText>
      {/* The outline is a black shape behind, not a border, which would leave a thin line around the color of the picked one. */}
      <View
        accessibilityRole={onPick && 'radiogroup'}
        style={{ padding: border.width, borderRadius: radius.md, backgroundColor: border.color }}
      >
        <View style={{ borderRadius: radius.md - border.width, overflow: 'hidden', backgroundColor: colors.white }}>
          {starts.map((start, i) => (
            <Option key={start} start={start} first={i === 0} selected={start === picked} onPick={onPick} disabled={disabled} />
          ))}
        </View>
      </View>
    </View>
  );
}

interface OptionProps extends Pick<StartOptionsProps, 'onPick' | 'disabled'> {
  start: string;
  first: boolean;
  selected: boolean;
}

function Option({ start, first, selected, onPick, disabled }: OptionProps) {
  const day = `${weekdayOf(start)}, ${formatDay(start)}`;
  return (
    <Pressable
      onPress={() => onPick?.(start)}
      disabled={!onPick || disabled}
      accessibilityRole={onPick && 'radio'}
      accessibilityLabel={`${day}, às ${formatClock(start)}`}
      accessibilityState={{ checked: selected, disabled }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 48,
        paddingHorizontal: 14,
        borderTopWidth: first ? 0 : 2,
        borderColor: colors.gridLine,
        backgroundColor: selected ? colors.purpleLight : pressed ? colors.lavender : colors.white,
      })}
    >
      {onPick && (
        <View
          style={{
            width: RADIO,
            height: RADIO,
            borderRadius: RADIO / 2,
            borderWidth: border.width,
            borderColor: border.color,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: selected ? colors.purple : colors.white,
          }}
        >
          {selected && <Check size={12} color={colors.white} strokeWidth={4.5} />}
        </View>
      )}
      <AppText style={{ flex: 1 }}>{day}</AppText>
      <AppText variant="h3">{formatClock(start)}</AppText>
    </Pressable>
  );
}
