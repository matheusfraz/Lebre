import type { BookingSummary, OrderSummary } from '@lebre/shared';
import { router, useFocusEffect } from 'expo-router';
import { CalendarCheck, ClipboardList, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppText, EmptyState, ErrorState, FittedText, Loading, SectionHeader, TabCards, TabPage } from '@/components';
import { useSuspension } from '@/features/account/api';
import { SuspensionCard } from '@/features/account/components/SuspensionCard';
import { useBookings } from '@/features/bookings/api';
import { Schedule } from '@/features/bookings/components/Schedule';
import { isOpen } from '@/features/bookings/schedule';
import { useSession } from '@/features/auth/session';
import { useAvailableOrders } from '@/features/quotes/api';
import { DirectOrderCard } from '@/features/quotes/components/ReceivedOrders';
import { countWords } from '@/lib/format';
import { useMyOrders } from '../api';
import { hasQuotesToSee, isLooking, OpenOrderCard, PastOrders } from '../components/OrderCards';
import { OrdersSummary } from '../components/OrdersSummary';
import { border, colors, radius, spacing } from '@/theme';

const newOrder = () => router.push('/orders/new');

/**
 * What I ordered as a client, each order in one place at a time: "Pedidos" while it looks for a professional,
 * "Agendados" from the accepted quote until the service is finished, and "Anteriores", back in "Pedidos", when it is over.
 * For a professional, the direct orders waiting for their answer come first, the same cards as in "Trabalho", where the
 * rest of their work lives.
 */
export function OrdersScreen() {
  const suspension = useSuspension();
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

  const underWay = orders.data?.filter(isLooking).length;
  const booked = bookings.data?.filter((b) => isOpen(b, 'client')).length;

  return (
    <TabPage
      page="orders"
      title="Pedidos"
      speech={orders.data?.length === 0 ? 'Bora fazer o primeiro pedido?' : undefined}
      below={!!orders.data?.length && <OrdersSummary orders={orders.data} />}
      onRefresh={() => Promise.all([orders.refetch(), bookings.refetch(), isPro && available.refetch()])}
      refreshing={active.isRefetching}
    >
      <TabCards
        value={tab}
        onChange={setTab}
        tabs={[
          {
            value: 'orders',
            label: 'Pedidos',
            icon: ClipboardList,
            detail: underWay === undefined ? undefined : countWords(underWay, 'em andamento', 'em andamento'),
          },
          {
            value: 'bookings',
            label: 'Agendados',
            icon: CalendarCheck,
            detail: booked === undefined ? undefined : countWords(booked, 'marcado', 'marcados'),
          },
        ]}
      />
      {suspension && (
        <SuspensionCard
          suspension={suspension}
          text="Seus pedidos em aberto foram cancelados. Depois desse dia, dá para abrir de novo. Os serviços já marcados continuam."
        />
      )}
      {tab === 'orders' && received.length > 0 && (
        <>
          <SectionHeader title="Enviados direto para você" />
          {received.map((o) => (
            <DirectOrderCard key={o.id} order={o} />
          ))}
        </>
      )}
      {active.isLoading ? (
        <Loading />
      ) : active.error ? (
        <ErrorState error={active.error} onRetry={() => active.refetch()} />
      ) : tab === 'orders' ? (
        orders.data?.length ? (
          <MyOrders orders={orders.data} bookings={bookings.data ?? []} />
        ) : (
          <EmptyState
            title="Nenhum pedido ainda"
            message="Descreva o que precisa e receba orçamentos de quem está perto."
            action="Fazer um pedido"
            onAction={newOrder}
          />
        )
      ) : (
        <Schedule bookings={bookings.data ?? []} side="client" />
      )}
    </TabPage>
  );
}

/** The orders looking for a professional first, those with quotes to choose from on top, then the ones that are over. */
function MyOrders({ orders, bookings }: { orders: OrderSummary[]; bookings: BookingSummary[] }) {
  const looking = orders.filter(isLooking).sort((a, b) => Number(hasQuotesToSee(b)) - Number(hasQuotesToSee(a)));
  const past = orders.filter((o) => !isLooking(o) && o.status !== 'CLOSED');
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm }}>
        <AppText variant="h2" style={{ flex: 1 }}>
          Em andamento
        </AppText>
        <NewOrderButton />
      </View>
      {looking.map((o) => (
        <OpenOrderCard key={o.id} order={o} />
      ))}
      {!looking.length && <AppText color={colors.muted}>Nenhum pedido em andamento agora.</AppText>}
      {past.length > 0 && (
        <>
          <SectionHeader title="Anteriores" />
          <PastOrders orders={past} bookings={bookings} />
        </>
      )}
    </>
  );
}

/** The yellow of "Fazer um pedido" on the home screen, in a small button. */
function NewOrderButton() {
  // On small phones the whole name would push the title of the section to a second line.
  const small = useWindowDimensions().width < 375;
  return (
    <Pressable
      onPress={newOrder}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Fazer um novo pedido"
      style={({ pressed }) => ({ marginRight: 3, transform: pressed ? [{ translateX: 2 }, { translateY: 2 }] : [] })}
    >
      <View
        style={{ position: 'absolute', top: 3, left: 3, right: -3, bottom: -3, borderRadius: radius.pill, backgroundColor: colors.ink }}
      />
      {/* The outline is a black shape behind, not a border, which would show a thin yellow line over the shadow. */}
      <View style={{ borderRadius: radius.pill, padding: border.width, backgroundColor: border.color }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            height: 33,
            paddingLeft: 11,
            paddingRight: 14,
            borderRadius: radius.pill,
            backgroundColor: colors.yellow,
          }}
        >
          <Plus size={18} color={colors.ink} strokeWidth={3} />
          <FittedText variant="label" color={colors.ink} style={{ fontSize: 15 }}>
            {small ? 'Novo' : 'Novo pedido'}
          </FittedText>
        </View>
      </View>
    </Pressable>
  );
}
