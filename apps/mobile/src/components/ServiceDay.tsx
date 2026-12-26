import { StyleSheet, View } from 'react-native';
import { formatClock, formatDay } from '@/lib/format';
import { border, colors, fontFamily, spacing } from '@/theme';
import { AppText } from './AppText';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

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
  const date = new Date(start);
  const hour = detail ?? `às ${formatClock(start)}`;
  const weekday = WEEKDAYS[date.getDay()];
  return (
    <View
      accessible
      accessibilityLabel={`${label ?? 'Dia do serviço'}: ${weekday}, ${formatDay(start)}, ${hour}`}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
    >
      <View style={styles.leaf}>
        <View style={[styles.weekday, onColor && { backgroundColor: colors.purple }]}>
          <AppText center color={onColor ? colors.white : colors.text} maxFontSizeMultiplier={1} style={styles.weekdayText}>
            {weekday.slice(0, 3).toLowerCase()}
          </AppText>
        </View>
        <AppText center maxFontSizeMultiplier={1} style={styles.number}>
          {date.getDate()}
        </AppText>
        <AppText center color={colors.muted} maxFontSizeMultiplier={1} style={styles.month}>
          {MONTHS[date.getMonth()]}
        </AppText>
      </View>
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

const styles = StyleSheet.create({
  // The outline is the black behind, not a border, which would leave a thin white line around the yellow on the phone.
  leaf: { width: 66, padding: border.width, borderRadius: 13, backgroundColor: border.color, overflow: 'hidden' },
  weekday: {
    backgroundColor: colors.yellow,
    borderBottomWidth: border.width,
    borderColor: border.color,
    borderTopLeftRadius: 10.5,
    borderTopRightRadius: 10.5,
  },
  weekdayText: { fontFamily: fontFamily.bold, fontSize: 13, lineHeight: 20 },
  number: { fontFamily: fontFamily.black, fontSize: 30, lineHeight: 36, letterSpacing: -1, backgroundColor: colors.white },
  month: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    lineHeight: 16,
    paddingBottom: 5,
    backgroundColor: colors.white,
    borderBottomLeftRadius: 10.5,
    borderBottomRightRadius: 10.5,
    overflow: 'hidden',
  },
});
