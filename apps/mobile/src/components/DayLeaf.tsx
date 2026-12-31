import { StyleSheet, View } from 'react-native';
import { weekdayOf } from '@/lib/format';
import { colors, fontFamily, lift } from '@/theme';
import { AppText } from './AppText';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** A day as the leaf of a calendar. Whoever shows it says the day in words beside it. */
export function DayLeaf({ date, onColor }: { date: string; onColor?: boolean }) {
  const day = new Date(date);
  return (
    <View style={styles.leaf}>
      <View style={[styles.weekday, onColor && { backgroundColor: colors.purple }]}>
        <AppText center color={onColor ? colors.white : colors.text} maxFontSizeMultiplier={1} style={styles.weekdayText}>
          {weekdayOf(date).slice(0, 3).toLowerCase()}
        </AppText>
      </View>
      <AppText center maxFontSizeMultiplier={1} style={styles.number}>
        {day.getDate()}
      </AppText>
      <AppText center color={colors.muted} maxFontSizeMultiplier={1} style={styles.month}>
        {MONTHS[day.getMonth()]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  leaf: { width: 62, borderRadius: 14, backgroundColor: colors.white, overflow: 'hidden', ...lift },
  weekday: {
    backgroundColor: colors.yellow,
  },
  weekdayText: { fontFamily: fontFamily.bold, fontSize: 13, lineHeight: 20 },
  number: { fontFamily: fontFamily.black, fontSize: 30, lineHeight: 36, letterSpacing: -1, backgroundColor: colors.white },
  month: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    lineHeight: 16,
    paddingBottom: 5,
    backgroundColor: colors.white,
  },
});
