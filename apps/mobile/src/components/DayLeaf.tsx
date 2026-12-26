import { StyleSheet, View } from 'react-native';
import { weekdayOf } from '@/lib/format';
import { border, colors, fontFamily } from '@/theme';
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
