import { formatBRL, type BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText, Badge, Sticker } from '@/components';
import { bookingStatusFor, formatWhen } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** A booked service in a list: category, price, status and date. Opens the service. */
export function BookingRow({ booking }: { booking: BookingSummary }) {
  return (
    <Pressable onPress={() => router.push(`/bookings/${booking.id}`)} accessibilityRole="button">
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="h3">{booking.order.category.name}</AppText>
          <AppText variant="h3" color={colors.purple}>
            {formatBRL(booking.quote.amountCents)}
          </AppText>
        </View>
        <AppText numberOfLines={2} color={colors.muted}>
          {booking.order.description}
        </AppText>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Badge {...bookingStatusFor(booking)} />
          <AppText variant="small" color={colors.muted}>
            {formatWhen(booking.scheduledStart)}
          </AppText>
        </View>
      </Sticker>
    </Pressable>
  );
}
