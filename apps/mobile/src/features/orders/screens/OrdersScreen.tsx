import { formatBRL, type BookingSummary, type OrderSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Badge, Button, Chip, EmptyState, ErrorState, Loading, Screen, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useBookings } from '@/features/bookings/api';
import { bookingStatus, formatWhen, orderStatusFor, timeAgo, timeLeft } from '@/lib/format';
import { categoryStyle, colors, radius, spacing } from '@/theme';
import { useMyOrders } from '../api';

function OrderRow({ order }: { order: OrderSummary }) {
  const { icon: Icon, color } = categoryStyle(order.category.slug);
  const status = orderStatusFor(order);
  const direct = order.type === 'DIRECT';
  return (
    <Pressable onPress={() => router.push(`/orders/${order.id}`)} accessibilityRole="button">
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ width: 44, height: 44, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={22} color={colors.ink} strokeWidth={2.5} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="h3">{order.category.name}</AppText>
            <AppText variant="small" color={colors.muted}>
              {direct ? 'Pedido direto' : `${order._count.quotes} orçamento${order._count.quotes === 1 ? '' : 's'}`} · {timeAgo(order.createdAt)}
            </AppText>
          </View>
          <ChevronRight size={22} color={colors.ink} />
        </View>
        {direct && order.targetProfessional && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.purpleSoft, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, padding: spacing.sm }}>
            <Avatar name={order.targetProfessional.user.name} size={32} round />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" color={colors.muted}>
                PEDIDO DIRETO PARA
              </AppText>
              <AppText variant="small" style={{ fontWeight: '800' }}>
                {order.targetProfessional.user.name}
              </AppText>
            </View>
          </View>
        )}
        <AppText numberOfLines={2}>{order.description}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <Badge label={status.label} color={status.color} icon={status.icon} />
          {direct && order.status === 'OPEN' && order.expiresAt && (
            <AppText variant="small" color={colors.muted}>
              {timeLeft(order.expiresAt)}
            </AppText>
          )}
        </View>
      </Sticker>
    </Pressable>
  );
}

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
          <Badge label={bookingStatus[booking.status]} color={booking.status === 'IN_PROGRESS' ? colors.category.sky : colors.category.mint} />
          <AppText variant="small" color={colors.muted}>
            {formatWhen(booking.scheduledStart)}
          </AppText>
        </View>
      </Sticker>
    </Pressable>
  );
}

export function OrdersScreen() {
  const { mode } = useSession();
  const pro = mode === 'professional';
  const [tab, setTab] = useState<'orders' | 'bookings'>(pro ? 'bookings' : 'orders');
  const orders = useMyOrders();
  const bookings = useBookings(pro ? 'professional' : 'client');
  const active = tab === 'orders' ? orders : bookings;

  return (
    <Screen onRefresh={() => active.refetch()} refreshing={active.isRefetching}>
      <AppText variant="h1">{pro ? 'Meus serviços' : 'Meus pedidos'}</AppText>
      {!pro && (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Chip label="Pedidos" selected={tab === 'orders'} onPress={() => setTab('orders')} />
          <Chip label="Serviços agendados" selected={tab === 'bookings'} onPress={() => setTab('bookings')} />
        </View>
      )}
      {active.isLoading ? (
        <Loading />
      ) : active.error ? (
        <ErrorState error={active.error} onRetry={() => active.refetch()} />
      ) : tab === 'orders' ? (
        orders.data?.length ? (
          orders.data.map((o) => <OrderRow key={o.id} order={o} />)
        ) : (
          <EmptyState title="Nenhum pedido ainda" message="Descreva o que precisa e receba orçamentos de quem está perto." />
        )
      ) : bookings.data?.length ? (
        bookings.data.map((b) => <BookingRow key={b.id} booking={b} />)
      ) : (
        <EmptyState title="Nada agendado" message={pro ? 'Quando um cliente aceitar seu orçamento, o serviço aparece aqui.' : 'Quando você aceitar um orçamento, o serviço aparece aqui.'} />
      )}
      {!pro && tab === 'orders' && <Button label="Novo pedido" icon={Plus} variant="secondary" onPress={() => router.push('/orders/new')} />}
    </Screen>
  );
}
