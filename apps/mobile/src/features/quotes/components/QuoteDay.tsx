import { View } from 'react-native';
import { ServiceDay } from '@/components';
import { colors, radius, spacing } from '@/theme';

/** The day and hour a quote is for, set apart from the message so that it is as easy to find as the price. */
export function QuoteDay({ start }: { start: string }) {
  return (
    <View style={{ flexDirection: 'row', padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.lavender }}>
      <ServiceDay start={start} label="Dia do serviço" />
    </View>
  );
}
