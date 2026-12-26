import { View } from 'react-native';
import { formatClock, formatDay, weekdayOf } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { DayLeaf } from './DayLeaf';

interface ServiceDayProps {
  start: string;
  /** Under the day, instead of its hour: "começou às 13h05". */
  detail?: string;
  label?: string;
  /** The top of the leaf in purple, over a background that is already yellow or lilac. */
  onColor?: boolean;
}

/** The day and hour of a service, as a leaf of a calendar with the same day written beside it. */
export function ServiceDay({ start, detail, label, onColor }: ServiceDayProps) {
  const hour = detail ?? `às ${formatClock(start)}`;
  const weekday = weekdayOf(start);
  return (
    <View
      accessible
      accessibilityLabel={`${label ?? 'Dia do serviço'}: ${weekday}, ${formatDay(start)}, ${hour}`}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
    >
      <DayLeaf date={start} onColor={onColor} />
      <View style={{ flex: 1 }}>
        {label && (
          <AppText variant="small" color={colors.muted}>
            {label}
          </AppText>
        )}
        <AppText variant="h2">
          {weekday}, {formatDay(start)}
        </AppText>
        <AppText variant="h3">{hour}</AppText>
      </View>
    </View>
  );
}
