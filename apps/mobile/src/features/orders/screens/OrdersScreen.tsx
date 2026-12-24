import { MAX_QUOTES_PER_ORDER, type OrderSummary } from '@lebre/shared';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText, Avatar, Badge, Button, Chip, EmptyState, ErrorState, Loading, Screen, SectionHeader, TicketCard } from '@/components';
import { useBookings } from '@/features/bookings/api';
import { BookingRow } from '@/features/bookings/components/BookingRow';
import { useSession } from '@/features/auth/session';
import { useAvailableOrders } from '@/features/quotes/api';
import { AvailableOrderCard } from '@/features/quotes/components/AvailableOrderCard';
import { isDeleted, orderStatusFor, personName, timeAgo, timeLeft } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useMyOrders } from '../api';

function OrderRow({ order }: { order: OrderSummary }) {
  const status = orderStatusFor(order);
  const direct = order.type === 'DIRECT';
  const openish = order.status === 'OPEN' || order.status === 'NEGOTIATING';
  const received = Math.min(order._count.quotes, MAX_QUOTES_PER_ORDER);
  return (
    <TicketCard
      category={order.category}
      subtitle={`${direct ? 'Pedido direto' : 'Para todos da região'} · ${timeAgo(order.createdAt)}`}
      right={<ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />}
      onPress={() => router.push(`/orders/${order.id}`)}
    >
      {direct && order.targetProfessional && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar
            name={order.targetProfessional.user.name}
            photoUrl={order.targetProfessional.user.photoUrl}
            size={32}
            round
            deleted={isDeleted(order.targetProfessional.user)}
          />
          <AppText variant="small" style={{ flex: 1 }}>
            Enviado para{' '}
            <AppText variant="small" style={{ fontWeight: '800' }}>
              {personName(order.targetProfessional.user)}
            </AppText>
          </AppText>
        </View>
      )}
      <AppText numberOfLines={2}>{order.description}</AppText>
      {/* While open to everyone, the client follows the quotes coming in, as the professionals see the slots. */}
      {!direct && openish && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: MAX_QUOTES_PER_ORDER }, (_, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 10,
                  borderRadius: 5,
                  borderWidth: 2,
                  borderColor: colors.ink,
                  backgroundColor: i < received ? colors.purple : colors.white,
                }}
              />
            ))}
          </View>
          <AppText variant="small" style={{ fontWeight: '700' }}>
            {received ? `${received} de ${MAX_QUOTES_PER_ORDER} orçamentos recebidos` : 'Aguardando os primeiros orçamentos'}
          </AppText>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <Badge label={status.label} color={status.color} icon={status.icon} />
        {direct && order.status === 'OPEN' && order.expiresAt && (
          <AppText variant="small" color={colors.muted}>
            {timeLeft(order.expiresAt)}
          </AppText>
        )}
      </View>
    </TicketCard>
  );
}

/**
 * What I ordered as a client: my orders and the services booked from them. For a professional, the direct orders
 * waiting for their answer come first, the same cards as in "Trabalho", where the rest of their work lives.
 */
export function OrdersScreen() {
  const [tab, setTab] = useState<'orders' | 'bookings'>('orders');
  const orders = useMyOrders();
  const bookings = useBookings('client');
  const active = tab === 'orders' ? orders : bookings;
  const { me } = useSession();
  const isPro = !!me?.professional?.verifiedAt;
  const available = useAvailableOrders(isPro);
  const received = (isPro && available.data?.filter((o) => o.type === 'DIRECT')) || [];
  // The tabs stay mounted: read the received orders again when coming back to this one.
  const refetchReceived = available.refetch;
  useFocusEffect(
    useCallback(() => {
      if (isPro) void refetchReceived();
    }, [isPro, refetchReceived]),
  );

  return (
    <Screen onRefresh={() => Promise.all([active.refetch(), isPro && available.refetch()])} refreshing={active.isRefetching}>
      <AppText variant="h1">Pedidos</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        <Chip label="Pedidos" selected={tab === 'orders'} onPress={() => setTab('orders')} />
        <Chip label="Serviços agendados" selected={tab === 'bookings'} onPress={() => setTab('bookings')} />
      </View>
      {tab === 'orders' && received.length > 0 && (
        <>
          <SectionHeader title={`Enviados direto para você (${received.length})`} />
          {received.map((o) => (
            <AvailableOrderCard key={o.id} order={o} />
          ))}
          <SectionHeader title="O que você pediu" />
        </>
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
        <EmptyState title="Nada agendado" message="Quando você aceitar um orçamento, o serviço aparece aqui." />
      )}
      {tab === 'orders' && <Button label="Novo pedido" icon={Plus} variant="secondary" onPress={() => router.push('/orders/new')} />}
    </Screen>
  );
}
