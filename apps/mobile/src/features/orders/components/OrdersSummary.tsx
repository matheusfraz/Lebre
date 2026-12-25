import type { OrderSummary } from '@lebre/shared';
import { View } from 'react-native';
import { FittedText } from '@/components';
import { colors, radius } from '@/theme';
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
  const running = count((o) => o.status === 'IN_PROGRESS');
  const done = count((o) => o.status === 'COMPLETED');
  const ended = count((o) => o.status === 'CANCELLED' || o.status === 'EXPIRED');
  return [
    { n: quoted, label: `${quoted} com orçamento`, color: colors.category.lilac },
    { n: waiting, label: `${waiting} aguardando`, color: colors.yellow },
    { n: running, label: `${running} em andamento`, color: colors.successSoft },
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
          <View
            key={c.label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 7,
              minHeight: 28,
              paddingLeft: 8,
              paddingRight: 11,
              borderRadius: radius.pill,
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: colors.white,
            }}
          >
            <View style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.ink, backgroundColor: c.color }} />
            <FittedText variant="small" color={colors.ink} maxFontSizeMultiplier={1.15} style={{ fontWeight: '700' }}>
              {c.label}
            </FittedText>
          </View>
        ))}
    </View>
  );
}
