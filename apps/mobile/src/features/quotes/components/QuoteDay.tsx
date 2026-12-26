import { View } from 'react-native';
import { ServiceDay } from '@/components';

/** The day and hour a quote is for, as a leaf of a calendar, so that it is as easy to find as the price. */
export function QuoteDay({ start }: { start: string }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <ServiceDay start={start} label="Dia do serviço" />
    </View>
  );
}
