import { MAX_QUOTES_PER_ORDER, type AvailableOrder } from '@lebre/shared';
import { router } from 'expo-router';
import { CircleX, Clock, MapPin } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, Button, Sticker } from '@/components';
import { formatKm, timeAgo, timeLeft, urgencyLabel } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** An order released to the professional, with how many quote slots are taken. */
export function AvailableOrderCard({ order }: { order: AvailableOrder }) {
  const direct = order.type === 'DIRECT';
  const filled = Math.min(order.quote_count, MAX_QUOTES_PER_ORDER);
  return (
    <Sticker color={direct ? colors.yellowSoft : colors.white} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
        <Badge label={order.category} color={colors.purpleSoft} />
        {direct ? (
          <Badge label={`Pedido direto · ${order.expires_at ? timeLeft(order.expires_at) : ''}`} color={colors.yellow} />
        ) : (
          <AppText variant="small" color={colors.muted}>
            {timeAgo(order.created_at)}
          </AppText>
        )}
      </View>
      <AppText variant="h3">{order.description}</AppText>
      {order.client_cancellations > 0 && <ClientCancellations count={order.client_cancellations} />}
      <View style={{ flexDirection: 'row', gap: spacing.lg, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <MapPin size={15} color={colors.muted} strokeWidth={2.5} />
          <AppText variant="small" color={colors.muted}>
            {order.neighborhood} · {formatKm(order.distanceKm)}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Clock size={15} color={colors.muted} strokeWidth={2.5} />
          <AppText variant="small" color={colors.muted}>
            {urgencyLabel[order.urgency]}
          </AppText>
        </View>
      </View>
      {!direct && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: MAX_QUOTES_PER_ORDER }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, borderWidth: 2, borderColor: colors.ink, backgroundColor: i < filled ? colors.purple : colors.white }} />
            ))}
          </View>
          <AppText variant="small" style={{ fontWeight: '700' }}>
            {filled} de {MAX_QUOTES_PER_ORDER} vagas preenchidas
          </AppText>
        </View>
      )}
      <Button
        label={filled >= MAX_QUOTES_PER_ORDER ? 'Vagas esgotadas' : 'Enviar orçamento'}
        compact
        variant="secondary"
        disabled={filled >= MAX_QUOTES_PER_ORDER}
        onPress={() => router.push(`/pro/quote/${order.id}`)}
      />
    </Sticker>
  );
}

/** How many booked services this client cancelled before, so the professional can decide. */
export function ClientCancellations({ count }: { count: number }) {
  return <Badge label={`Cliente já cancelou ${count} ${count === 1 ? 'serviço agendado' : 'serviços agendados'}`} color={colors.category.coral} icon={CircleX} />;
}
