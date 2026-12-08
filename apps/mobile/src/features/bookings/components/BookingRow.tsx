import { formatBRL, type BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { AppText, Badge, TicketCard } from '@/components';
import { bookingStatusFor, formatWhen } from '@/lib/format';

/** A booked service in a list: category, when, price and status. Opens the service. */
export function BookingRow({ booking }: { booking: BookingSummary }) {
  return (
    <TicketCard
      category={booking.order.category}
      subtitle={formatWhen(booking.scheduledStart)}
      right={<AppText variant="h3">{formatBRL(booking.quote.amountCents)}</AppText>}
      onPress={() => router.push(`/bookings/${booking.id}`)}
    >
      <AppText numberOfLines={2}>{booking.order.description}</AppText>
      <Badge {...bookingStatusFor(booking)} />
    </TicketCard>
  );
}
