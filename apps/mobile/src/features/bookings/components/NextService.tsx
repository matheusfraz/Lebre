import { formatBRL, type BookingDetail, type BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, MessageCircle } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Button, DayLeaf, Sticker } from '@/components';
import { daysUntilService, formatClock, isDeleted, personFirstName, personName, sameDay } from '@/lib/format';
import { colors, orderCard, spacing } from '@/theme';
import { useBooking } from '../api';
import type { Side } from '../schedule';
import { Perforation } from './Perforation';
import { ShowCode } from './StartCode';

interface NextServiceProps {
  booking?: BookingSummary;
  side: Side;
  accent: { color: string; onColor: string };
  /** In the chat with the other side: the price instead of who it is with, and no button to the chat. */
  inChat?: boolean;
}

/** The service to get ready for, with the chat with the other side one tap away, or where services come from while there is none. */
export function NextService({ booking: b, side, accent, inChat }: NextServiceProps) {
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
        <Service booking={b} side={side} inChat={inChat} />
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

function Service({ booking: b, side, inChat }: { booking: BookingSummary; side: Side; inChat?: boolean }) {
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
            {inChat
              ? formatBRL(b.quote.amountCents)
              : side === 'client'
                ? `Com ${personName(other, 'profissional do Lebre')}`
                : personFirstName(other, 'Cliente do Lebre')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={2}>
            {detail?.order.address.text ?? b.order.address.neighborhood}
          </AppText>
        </View>
        <ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />
      </Pressable>
      {/* What the client gives the professional on arrival, at hand on the day of the service. */}
      {detail?.startCode && sameDay(new Date(b.scheduledStart), new Date()) && (
        <>
          <Perforation />
          <View style={{ padding: orderCard.padding, gap: spacing.sm }}>
            <ShowCode code={detail.startCode} other={personFirstName(other)} brief />
          </View>
        </>
      )}
      {(b.completedByProAt || !inChat) && (
        <View style={{ paddingHorizontal: orderCard.padding, paddingBottom: orderCard.padding }}>
          {b.completedByProAt ? (
            <Button label="Confirmar se terminou" variant="secondary" flat compact onPress={open} />
          ) : (
            !isDeleted(other) && <ChatButton booking={detail} loading={isLoading} />
          )}
        </View>
      )}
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
