import type { BookingDetail, BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, MessageCircle } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Button, DayLeaf, orderCard, Sticker } from '@/components';
import { daysUntilService, formatClock, isDeleted, personFirstName, personName, sameDay } from '@/lib/format';
import { border, colors, radius, spacing } from '@/theme';
import { useBooking } from '../api';
import type { Side } from '../schedule';

interface NextServiceProps {
  booking?: BookingSummary;
  side: Side;
  accent: { color: string; onColor: string };
}

/** The service to get ready for, with the chat with the other side one tap away, or where services come from while there is none. */
export function NextService({ booking: b, side, accent }: NextServiceProps) {
  const title = b?.completedByProAt ? 'Falta sua resposta' : b?.startedAt ? 'Serviço de agora' : 'Próximo serviço';
  const state = b && !b.completedByProAt && (b.startedAt ? 'Em andamento' : daysUntilService(b.scheduledStart));
  return (
    <Sticker
      top={{
        color: accent.color,
        content: (
          <>
            <AppText variant="label" color={accent.onColor} style={{ flex: 1 }}>
              {title}
            </AppText>
            {state && (
              <AppText variant="small" color={accent.onColor} style={{ fontWeight: '700' }}>
                {state}
              </AppText>
            )}
          </>
        ),
      }}
    >
      {b ? (
        <Service booking={b} side={side} />
      ) : (
        <View style={{ padding: orderCard.padding, gap: 2 }}>
          <AppText variant="h3">Nenhum marcado</AppText>
          <AppText variant="small" color={colors.muted}>
            Ele aparece aqui quando {side === 'client' ? 'você escolher um orçamento' : 'um cliente escolher seu orçamento'}.
          </AppText>
        </View>
      )}
    </Sticker>
  );
}

function Service({ booking: b, side }: { booking: BookingSummary; side: Side }) {
  // The street, the code and the chat come with the service itself, not with the list.
  const { data: detail, isLoading } = useBooking(b.id);
  const other = side === 'client' ? b.professional.user : b.client;
  const open = () => router.push(`/bookings/${b.id}`);

  return (
    <>
      <Pressable
        onPress={open}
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
            {side === 'client' ? `Com ${personName(other, 'profissional do Lebre')}` : personFirstName(other, 'Cliente do Lebre')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={2}>
            {detail?.order.address.text ?? b.order.address.neighborhood}
          </AppText>
        </View>
        <ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />
      </Pressable>
      <View style={{ paddingHorizontal: orderCard.padding, paddingBottom: orderCard.padding, gap: orderCard.gap }}>
        {detail?.startCode && sameDay(new Date(b.scheduledStart), new Date()) && (
          <TodayCode code={detail.startCode} other={personFirstName(other, 'o profissional')} />
        )}
        {b.completedByProAt ? (
          <Button label="Confirmar se terminou" variant="secondary" flat compact onPress={open} />
        ) : (
          !isDeleted(other) && <ChatButton booking={detail} loading={isLoading} />
        )}
      </View>
    </>
  );
}

function ChatButton({ booking, loading }: { booking?: BookingDetail; loading: boolean }) {
  return (
    <Button
      label="Conversar"
      icon={MessageCircle}
      variant="secondary"
      flat
      compact
      disabled={loading}
      onPress={() => router.push(booking?.conversationId ? `/chats/${booking.conversationId}` : '/chats')}
    />
  );
}

/** What the client gives the professional on arrival, at hand on the day of the service. */
function TodayCode({ code, other }: { code: string; other: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: 10,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: border.width,
        borderColor: border.color,
        backgroundColor: colors.purpleLight,
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="label">Seu código</AppText>
        <AppText variant="small">Passe quando {other} chegar</AppText>
      </View>
      <AppText variant="h1" accessibilityLabel={code.split('').join(' ')} maxFontSizeMultiplier={1.1} style={{ letterSpacing: 4 }}>
        {code}
      </AppText>
    </View>
  );
}
