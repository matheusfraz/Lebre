import { START_WITHIN_DAYS } from '@lebre/shared';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components';
import { formatDay } from '@/lib/format';
import { border, colors, radius, spacing } from '@/theme';

interface DeadlineOptionsProps {
  /** Days until the service has to start; undefined: as soon as possible. */
  value: number | undefined;
  onChange: (days: number | undefined) => void;
}

/** Until when the client wants the service, two options to a line. Each limit shows its date, counted from today. */
export function DeadlineOptions({ value, onChange }: DeadlineOptionsProps) {
  const lastDay = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return formatDay(date.toISOString());
  };
  const options = [
    { days: undefined, label: 'O mais cedo possível', detail: 'sem data limite' },
    ...START_WITHIN_DAYS.map((days) => ({ days, label: `Em até ${days} dias`, detail: `até ${lastDay(days)}` })),
  ];
  return (
    <View style={{ gap: spacing.sm }}>
      {[options.slice(0, 2), options.slice(2)].map((line, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: spacing.sm }}>
          {line.map(({ days, label, detail }) => {
            const selected = days === value;
            return (
              <Pressable
                key={label}
                onPress={() => onChange(days)}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${detail}`}
                accessibilityState={{ selected }}
                style={{
                  flex: 1,
                  gap: 2,
                  borderWidth: border.width,
                  borderColor: border.color,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  backgroundColor: selected ? colors.purple : colors.white,
                }}
              >
                <AppText variant="small" color={selected ? colors.white : colors.ink} style={{ fontWeight: '800' }}>
                  {label}
                </AppText>
                <AppText variant="small" color={selected ? colors.white : colors.muted}>
                  {detail}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
