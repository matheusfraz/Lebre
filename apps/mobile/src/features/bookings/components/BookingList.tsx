import { formatBRL, type BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { CategoryCircle, ListCard, ListRow, OrderCardSize } from '@/components';
import { bookingStatusFor, formatSchedule } from '@/lib/format';

/** "Agendado para..." and "Concluído em..." already say the day. */
const dayInStatus = (b: BookingSummary) => b.status === 'COMPLETED' || (b.status === 'SCHEDULED' && !b.startedAt);

/** The services a client booked, in one card: category, price and status, which says when. Each opens its service. */
export function BookingList({ bookings }: { bookings: BookingSummary[] }) {
  return (
    <OrderCardSize>
      <ListCard>
        {bookings.map((b) => (
          <ListRow
            key={b.id}
            left={<CategoryCircle slug={b.order.category.slug} />}
            title={b.order.category.name}
            value={formatBRL(b.quote.amountCents)}
            detail={dayInStatus(b) ? b.order.description : `${formatSchedule(b.scheduledStart)} · ${b.order.description}`}
            status={bookingStatusFor(b, true)}
            onPress={() => router.push(`/bookings/${b.id}`)}
          />
        ))}
      </ListCard>
    </OrderCardSize>
  );
}
