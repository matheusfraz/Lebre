import { Pressable, View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { colors, radius, spacing } from '@/theme';

/** Days to choose from when the client set no last day. */
const DAYS_AHEAD = 30;
const HOURS = Array.from({ length: 16 }, (_, i) => i + 6);
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** The day (midnight) and the hour a professional picked, each one empty until they do. */
export interface Start {
  day?: Date;
  hour?: number;
}

const at = (day: Date, hour: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour);
const isFree = (day: Date, hour: number) => at(day, hour).getTime() > Date.now();

/** The moment picked, once it has both the day and an hour that is still ahead. */
export const startOf = ({ day, hour }: Start) => (day && hour !== undefined && isFree(day, hour) ? at(day, hour) : undefined);

/** The days that can be booked: from today (while it has an hour left) to the last day the client accepts. */
export function daysUntil(startBy: string | null): Date[] {
  const now = new Date();
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
  return days.filter((day) => isFree(day, HOURS[HOURS.length - 1]) && (!startBy || day.getTime() <= new Date(startBy).getTime()));
}

/**
 * One day and one hour, for the start proposed in a quote. The days come as in a calendar, with only the weeks that
 * have a day to choose, and the hours of the picked day below.
 */
export function StartPicker({ days, value, onChange }: { days: Date[]; value: Start; onChange: (start: Start) => void }) {
  const { day, hour } = value;
  // Empty places so that each day falls under its weekday.
  const cells: (Date | null)[] = [...Array.from({ length: days[0]?.getDay() ?? 0 }, () => null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const months = [...new Set(days.map((d) => d.toLocaleDateString('pt-BR', { month: 'long' })))].join(' e ');

  return (
    <Sticker shadow={false} contentStyle={{ padding: spacing.md, gap: spacing.md }}>
      <AppText variant="h3">{months.charAt(0).toUpperCase() + months.slice(1)}</AppText>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((name) => (
            <AppText key={name} variant="small" center color={colors.muted} maxFontSizeMultiplier={1.1} style={{ flex: 1 }}>
              {name}
            </AppText>
          ))}
        </View>
        {weeks.map((week, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            {week.map((d, j) => (
              <View key={j} style={{ flex: 1, paddingHorizontal: 2 }}>
                {d && (
                  <Choice
                    label={String(d.getDate())}
                    spoken={d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                    selected={d.getTime() === day?.getTime()}
                    onPress={() => onChange({ day: d, hour: hour !== undefined && isFree(d, hour) ? hour : undefined })}
                  />
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
      {day && (
        <>
          <View style={{ height: 2, backgroundColor: colors.gridLine }} />
          <AppText variant="h3">A que horas?</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 }}>
            {HOURS.filter((h) => isFree(day, h)).map((h) => (
              <View key={h} style={{ width: '25%', paddingHorizontal: 2 }}>
                <Choice label={`${h}h`} spoken={`${h} horas`} selected={h === hour} onPress={() => onChange({ day, hour: h })} />
              </View>
            ))}
          </View>
        </>
      )}
    </Sticker>
  );
}

function Choice({ label, spoken, selected, onPress }: { label: string; spoken: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        height: 42,
        borderRadius: radius.sm,
        borderWidth: 2,
        borderColor: selected ? colors.ink : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? colors.purple : pressed ? colors.purpleLight : colors.lavender,
      })}
    >
      <AppText color={selected ? colors.white : colors.ink} maxFontSizeMultiplier={1.2} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}
