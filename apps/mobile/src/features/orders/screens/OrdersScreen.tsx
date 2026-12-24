import type { OrderSummary } from '@lebre/shared';
import { router, useFocusEffect } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { EmptyState, ErrorState, Loading, SectionHeader, SectionTabs, TabPage } from '@/components';
import { useBookings } from '@/features/bookings/api';
import { BookingList } from '@/features/bookings/components/BookingList';
import { useSession } from '@/features/auth/session';
import { useAvailableOrders } from '@/features/quotes/api';
import { AvailableOrderCard } from '@/features/quotes/components/AvailableOrderCard';
import { useMyOrders } from '../api';
import { hasQuotesToSee, OrderList, QuotedOrderCard } from '../components/OrderCards';

/** Services booked and not finished yet. */
const ACTIVE = ['SCHEDULED', 'IN_PROGRESS'];

/** What the hare says, by what matters most now: quotes to choose from, then services booked. */
function speechFor(orders: number, toChoose: number, booked: number): string {
  if (toChoose) return toChoose === 1 ? 'Chegou orçamento! Vem escolher' : `${toChoose} pedidos esperando você escolher`;
  if (booked) return booked === 1 ? 'Você tem 1 serviço marcado' : `Você tem ${booked} serviços marcados`;
  return orders ? 'Tudo em dia por aqui!' : 'Bora fazer o primeiro pedido?';
}

const newOrder = () => router.push('/orders/new');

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

  const toChoose = orders.data?.filter(hasQuotesToSee).length ?? 0;
  const booked = bookings.data?.filter((b) => ACTIVE.includes(b.status)).length ?? 0;

  return (
    <TabPage
      page="orders"
      title="Pedidos"
      speech={orders.data && speechFor(orders.data.length, toChoose, booked)}
      onRefresh={() => Promise.all([active.refetch(), isPro && available.refetch()])}
      refreshing={active.isRefetching}
    >
      <SectionTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'orders', label: 'Pedidos' },
          { value: 'bookings', label: 'Agendados', count: booked },
        ]}
      />
      {tab === 'orders' && received.length > 0 && (
        <>
          <SectionHeader title="Enviados direto para você" />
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
          <MyOrders orders={orders.data} />
        ) : (
          <EmptyState
            title="Nenhum pedido ainda"
            message="Descreva o que precisa e receba orçamentos de quem está perto."
            action="Fazer um pedido"
            onAction={newOrder}
          />
        )
      ) : bookings.data?.length ? (
        <BookingList bookings={bookings.data} />
      ) : (
        <EmptyState title="Nada agendado" message="Quando você aceitar um orçamento, o serviço aparece aqui." />
      )}
    </TabPage>
  );
}

/** The orders with quotes to choose from first, then the others together. */
function MyOrders({ orders }: { orders: OrderSummary[] }) {
  const quoted = orders.filter(hasQuotesToSee);
  const others = orders.filter((o) => !hasQuotesToSee(o));
  return (
    <>
      {quoted.map((o) => (
        <QuotedOrderCard key={o.id} order={o} />
      ))}
      <SectionHeader title={quoted.length ? 'Outros pedidos' : 'Seus pedidos'} action="Novo pedido" actionIcon={Plus} onAction={newOrder} />
      {others.length > 0 && <OrderList orders={others} />}
    </>
  );
}
