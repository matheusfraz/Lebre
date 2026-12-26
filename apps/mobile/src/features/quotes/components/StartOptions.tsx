import { Pressable, View } from 'react-native';
import { AppText, DayLeaf } from '@/components';
import { byDay, formatClock, weekdayOf } from '@/lib/format';
import { border, colors, radius, spacing } from '@/theme';

interface StartOptionsProps {
  starts: string[];
  picked?: string;
  /** Without it they only show. */
  onPick?: (start: string) => void;
  disabled?: boolean;
}

/** The days and hours of a quote that offers more than one, for the client to pick: a leaf for each day, its hours beside. */
export function StartOptions({ starts, picked, onPick, disabled }: StartOptionsProps) {
  return (
    <View
      accessibilityRole={onPick && 'radiogroup'}
      style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.lavender }}
    >
      <AppText variant="small" color={colors.muted}>
        {onPick ? 'Escolha o dia e a hora' : 'Dias e horas oferecidos'}
      </AppText>
      {byDay(starts).map(({ day, starts: hours }, i) => {
        const title = `${weekdayOf(hours[0])}, ${day}`;
        return (
          <View key={day} style={{ gap: spacing.md }}>
            {i > 0 && <View style={{ height: 2, backgroundColor: colors.gridLine }} />}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <DayLeaf date={hours[0]} />
              <View style={{ flex: 1, gap: 7 }}>
                <AppText variant="h3">{title}</AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {hours.map((start) => {
                    const selected = start === picked;
                    return (
                      <Pressable
                        key={start}
                        onPress={() => onPick?.(start)}
                        disabled={!onPick || disabled}
                        accessibilityRole={onPick && 'radio'}
                        accessibilityLabel={`${title}, às ${formatClock(start)}`}
                        accessibilityState={{ checked: selected, disabled }}
                        style={({ pressed }) => ({
                          minWidth: 64,
                          height: 44,
                          paddingHorizontal: spacing.sm,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: border.width,
                          borderColor: border.color,
                          borderRadius: 13,
                          backgroundColor: selected ? colors.purple : pressed ? colors.purpleLight : colors.white,
                        })}
                      >
                        <AppText variant="label" color={selected ? colors.white : colors.ink} maxFontSizeMultiplier={1.2}>
                          {formatClock(start)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}
