import { formatBRL, type MyQuote } from '@lebre/shared';
import { router } from 'expo-router';
import { CategoryCircle, ListCard, ListRow, OrderCardSize, SectionHeader } from '@/components';
import { formatStarts, personFirstName, quoteStatusFor } from '@/lib/format';

/** Still in play: the client may choose it, or it ran out of hours and the professional can send new ones. */
export const isInPlay = (q: MyQuote) =>
  (q.order.status === 'OPEN' || q.order.status === 'NEGOTIATING') && ['SENT', 'PAUSED', 'EXPIRED'].includes(q.status);

/** The quotes a professional sent: the ones still in play first, then the ones that were answered or whose order is over. */
export function SentQuotes({ quotes }: { quotes: MyQuote[] }) {
  const inPlay = quotes.filter(isInPlay);
  const past = quotes.filter((q) => !isInPlay(q));
  return (
    <>
      {inPlay.length > 0 && <SectionHeader title="Em aberto" />}
      {inPlay.length > 0 && <QuoteRows quotes={inPlay} />}
      {past.length > 0 && <SectionHeader title="Anteriores" />}
      {past.length > 0 && <QuoteRows quotes={past} />}
    </>
  );
}

function QuoteRows({ quotes }: { quotes: MyQuote[] }) {
  return (
    <OrderCardSize>
      <ListCard>
        {quotes.map((q) => (
          <ListRow
            key={q.id}
            left={<CategoryCircle slug={q.order.category.slug} />}
            title={q.order.category.name}
            value={formatBRL(q.amountCents)}
            detail={q.order.description}
            note={`${personFirstName(q.order.client, 'Cliente do Lebre')}${whenOf(q)}`}
            status={quoteStatusFor(q)}
            onPress={() => router.push(`/orders/${q.orderId}`)}
          />
        ))}
      </ListCard>
    </OrderCardSize>
  );
}

/** ", 28/12 às 9h" or ", 3 horários": all of them are on the screen of the order. */
function whenOf({ starts }: MyQuote): string {
  if (!starts.length) return '';
  return starts.length === 1 ? `, ${formatStarts(starts)}` : `, ${starts.length} horários`;
}
