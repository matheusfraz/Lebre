import type { BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, MessageCircle } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Button, DayLeaf, orderCard, Sticker } from '@/components';
import { useBooking } from '@/features/bookings/api';
import { daysUntilService, formatClock, isDeleted, personFirstName } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** The service to get ready for, with the chat with the client one tap away, or where services come from while there is none. */
export function NextService({ booking }: { booking?: BookingSummary }) {
  const state = booking && (booking.startedAt ? 'Em andamento' : daysUntilService(booking.scheduledStart));
  return (
    <Sticker
      top={{
        color: colors.yellow,
        content: (
          <>
            <AppText variant="label" style={{ flex: 1 }}>
              {booking?.startedAt ? 'Serviço de agora' : 'Próximo serviço'}
            </AppText>
            {state && (
              <AppText variant="small" style={{ fontWeight: '700' }}>
                {state}
              </AppText>
            )}
          </>
        ),
      }}
    >
      {booking ? (
        <Service booking={booking} />
      ) : (
        <View style={{ padding: orderCard.padding, gap: 2 }}>
          <AppText variant="h3">Nenhum marcado</AppText>
          <AppText variant="small" color={colors.muted}>
            Ele aparece aqui quando um cliente escolher seu orçamento.
          </AppText>
        </View>
      )}
    </Sticker>
  );
}

function Service({ booking: b }: { booking: BookingSummary }) {
  // The street and the chat come with the service itself, not with the list.
  const { data: detail, isLoading } = useBooking(b.id);

  return (
    <>
      <Pressable
        onPress={() => router.push(`/bookings/${b.id}`)}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: orderCard.padding,
          backgroundColor: pressed ? colors.lavender : colors.white,
        })}
      >
        <DayLeaf date={b.scheduledStart} onColor />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="h2" numberOfLines={2}>
            {b.order.category.name} às {formatClock(b.scheduledStart)}
          </AppText>
          <AppText variant="small" numberOfLines={1} style={{ fontWeight: '700' }}>
            {personFirstName(b.client, 'Cliente do Lebre')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={2}>
            {detail?.order.address.text ?? b.order.address.neighborhood}
          </AppText>
        </View>
        <ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />
      </Pressable>
      {!isDeleted(b.client) && (
        <View style={{ paddingHorizontal: orderCard.padding, paddingBottom: orderCard.padding }}>
          <Button
            label="Conversar"
            icon={MessageCircle}
            variant="secondary"
            flat
            compact
            disabled={isLoading}
            onPress={() => router.push(detail?.conversationId ? `/chats/${detail.conversationId}` : '/chats')}
          />
        </View>
      )}
    </>
  );
}
