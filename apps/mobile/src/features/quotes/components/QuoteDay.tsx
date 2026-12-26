import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { formatClock, formatDay } from '@/lib/format';
import { border, colors, fontFamily, radius, spacing } from '@/theme';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** The day and hour a quote is for, as a leaf of a calendar with the same day written beside it. */
export function QuoteDay({ start }: { start: string }) {
  const date = new Date(start);
  const weekday = WEEKDAYS[date.getDay()];
  return (
    <View accessible accessibilityLabel={`Dia do serviço: ${weekday}, ${formatDay(start)}, às ${formatClock(start)}`} style={styles.box}>
      <View style={styles.leaf}>
        <View style={styles.weekday}>
          <AppText center maxFontSizeMultiplier={1} style={styles.weekdayText}>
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
        <AppText variant="small" color={colors.muted}>
          Dia do serviço
        </AppText>
        <AppText variant="h2">
          {weekday}, {formatDay(start)}
        </AppText>
        <AppText variant="h3">às {formatClock(start)}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.lavender,
  },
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
