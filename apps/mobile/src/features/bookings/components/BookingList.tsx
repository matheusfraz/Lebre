import { formatBRL, type BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { CategoryIcon, ListCard, ListRow } from '@/components';
import { bookingStatusFor, formatSchedule } from '@/lib/format';

/** Booked services in one card: category, price and status, which says when until it is finished. Each opens its service. */
export function BookingList({ bookings }: { bookings: BookingSummary[] }) {
  return (
    <ListCard>
      {bookings.map((b) => (
        <ListRow
          key={b.id}
          left={<CategoryIcon slug={b.order.category.slug} />}
          title={b.order.category.name}
          value={formatBRL(b.quote.amountCents)}
          detail={b.status === 'SCHEDULED' ? b.order.description : `${formatSchedule(b.scheduledStart)} · ${b.order.description}`}
          status={bookingStatusFor(b)}
          onPress={() => router.push(`/bookings/${b.id}`)}
        />
      ))}
    </ListCard>
  );
}
