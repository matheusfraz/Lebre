import type { OrderSummary } from '@lebre/shared';
import { View } from 'react-native';
import { SummaryPill } from '@/components';
import { colors } from '@/theme';
import { hasQuotesToSee } from './OrderCards';

/** Under the title of "Pedidos": only what waits for me, a quote to choose. How many are under way or booked is on the cards of the tabs. */
export function OrdersSummary({ orders }: { orders: OrderSummary[] }) {
  const quoted = orders.filter(hasQuotesToSee).length;
  if (!quoted) return null;
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <SummaryPill label={`${quoted} com orçamento`} color={colors.category.lilac} />
    </View>
  );
}
