import { formatBRL, type BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { CategoryCircle, ListCard, ListRow } from '@/components';
import { bookingStatusFor, formatSchedule } from '@/lib/format';

/** Booked services in one card: category, price and status, which says when until it is finished. Each opens its service. */
export function BookingList({ bookings, isClient = false }: { bookings: BookingSummary[]; isClient?: boolean }) {
  return (
    <ListCard>
      {bookings.map((b) => (
        <ListRow
          key={b.id}
          left={<CategoryCircle slug={b.order.category.slug} />}
          title={b.order.category.name}
          value={formatBRL(b.quote.amountCents)}
          detail={b.status === 'SCHEDULED' ? b.order.description : `${formatSchedule(b.scheduledStart)} · ${b.order.description}`}
          status={bookingStatusFor(b, isClient)}
          onPress={() => router.push(`/bookings/${b.id}`)}
        />
      ))}
    </ListCard>
  );
}
