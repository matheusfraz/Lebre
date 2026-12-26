import type { OrderSummary } from '@lebre/shared';
import { View } from 'react-native';
import { SummaryPill } from '@/components';
import { colors } from '@/theme';
import { hasQuotesToSee } from './OrderCards';

/** Lines that fit beside the hare. */
const SHOWN = 2;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** How my orders stand, by what matters most now. Same colors as the status of each one in the list. */
function countsOf(orders: OrderSummary[]) {
  const count = (test: (o: OrderSummary) => boolean) => orders.filter(test).length;
  const quoted = count(hasQuotesToSee);
  const waiting = count((o) => (o.status === 'OPEN' || o.status === 'NEGOTIATING') && !hasQuotesToSee(o));
  const booked = count((o) => o.status === 'CLOSED');
  const done = count((o) => o.status === 'COMPLETED');
  const ended = count((o) => o.status === 'CANCELLED' || o.status === 'EXPIRED');
  return [
    { n: quoted, label: `${quoted} com orçamento`, color: colors.category.lilac },
    { n: waiting, label: `${waiting} aguardando`, color: colors.yellow },
    { n: booked, label: plural(booked, 'agendado', 'agendados'), color: colors.successSoft },
    { n: done, label: plural(done, 'concluído', 'concluídos'), color: colors.category.mint },
    { n: ended, label: plural(ended, 'encerrado', 'encerrados'), color: colors.category.coral },
  ].filter((c) => c.n > 0);
}

/** Under the title of "Pedidos": how many orders there are in each situation, the two that matter most. */
export function OrdersSummary({ orders }: { orders: OrderSummary[] }) {
  return (
    <View style={{ alignItems: 'flex-start', gap: 6 }}>
      {countsOf(orders)
        .slice(0, SHOWN)
        .map((c) => (
          <SummaryPill key={c.label} label={c.label} color={c.color} />
        ))}
    </View>
  );
}
