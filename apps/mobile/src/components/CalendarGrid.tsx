import type { ReactNode } from 'react';
import { View } from 'react-native';
import { border, colors } from '@/theme';
import { AppText } from './AppText';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Days in a row laid out in weeks, each under its weekday. `children` draws a day. */
export function CalendarGrid({ days, children }: { days: Date[]; children: (day: Date) => ReactNode }) {
  // Empty places before the first day and after the last one.
  const cells: (Date | null)[] = [...Array.from({ length: days[0]?.getDay() ?? 0 }, () => null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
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
          {week.map((day, j) => (
            <View key={j} style={{ flex: 1, paddingHorizontal: 2 }}>
              {day && children(day)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

interface DayMarkProps {
  color?: string;
  onColor?: string;
  children: ReactNode;
}

/** A small round mark on the corner of a day: a number, "!" or an icon. The day says it in words. */
export function DayMark({ color = colors.yellow, onColor = colors.ink, children }: DayMarkProps) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -6,
        right: -3,
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: border.color,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {typeof children === 'object' ? (
        children
      ) : (
        <AppText color={onColor} maxFontSizeMultiplier={1} style={{ fontSize: 12, lineHeight: 15, fontWeight: '800' }}>
          {children}
        </AppText>
      )}
    </View>
  );
}
