import { BOOKING_CAP, formatBRL, type MyQuote } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, CreditCard } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Badge, Button, Chip, EmptyState, ErrorState, IconButton, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useBookings } from '@/features/bookings/api';
import { BookingRow } from '@/features/bookings/components/BookingRow';
import { useAvailableOrders, useMyQuotes } from '@/features/quotes/api';
import { AvailableOrderCard } from '@/features/quotes/components/AvailableOrderCard';
import { formatWhen, quoteStatusFor, timeAgo } from '@/lib/format';
import { categoryStyle, colors, radius, spacing } from '@/theme';

type Section = 'received' | 'quotes' | 'schedule';

const ACTIVE = ['SCHEDULED', 'IN_PROGRESS'];

/** The "Trabalho" tab, only for subscribed professionals: new orders from the region, quotes sent and the schedule. */
export function WorkScreen() {
  const { me } = useSession();
  if (!me?.professional?.subscriptionActive) return <Locked hasProfile={!!me?.professional} />;
  return <Work />;
}

/** Reached by a link while the subscription is not active: the tab itself is hidden then. */
function Locked({ hasProfile }: { hasProfile: boolean }) {
  return (
    <Screen>
      <AppText variant="h1">Trabalho</AppText>
      <EmptyState
        title={hasProfile ? 'Sua assinatura não está ativa' : 'Só para profissionais'}
        message={hasProfile ? 'Reative a assinatura para voltar a receber pedidos de clientes.' : 'Cadastre-se como profissional para receber pedidos de clientes da sua região.'}
      />
      <Button label={hasProfile ? 'Ver assinatura' : 'Quero trabalhar no Lebre'} variant="secondary" onPress={() => router.push(hasProfile ? '/pro/subscription' : '/pro/become')} />
    </Screen>
  );
}

function Work() {
  const { me } = useSession();
  const pro = me?.professional;
  const [section, setSection] = useState<Section>('received');
  const orders = useAvailableOrders();
  const quotes = useMyQuotes();
  const bookings = useBookings('professional');

  const busy = pro?.status === 'BUSY';
  const active = bookings.data?.filter((b) => ACTIVE.includes(b.status)).length ?? 0;
  const cap = BOOKING_CAP[pro?.plan ?? 'STANDARD'];
  // Every service a client confirmed: the next ones first (soonest on top), then the past ones (latest on top).
  const all = bookings.data ?? [];
  const upcoming = all.filter((b) => ACTIVE.includes(b.status)).sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
  const past = all.filter((b) => !ACTIVE.includes(b.status)).sort((a, b) => b.scheduledStart.localeCompare(a.scheduledStart));
  const current = section === 'received' ? orders : section === 'quotes' ? quotes : bookings;

  return (
    <Screen onRefresh={() => Promise.all([orders.refetch(), quotes.refetch(), bookings.refetch()])} refreshing={current.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="h1">Trabalho</AppText>
        <IconButton icon={CreditCard} label="Assinatura" size={48} onPress={() => router.push('/pro/subscription')} />
      </View>

      <Sticker color={busy ? colors.category.coral : colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <Badge label={busy ? 'Ocupado' : 'Disponível'} color={busy ? colors.white : colors.category.mint} dotColor={busy ? colors.danger : colors.success} />
        <AppText variant="h2" color={busy ? colors.ink : colors.white}>
          {active} de {cap} serviços em andamento
        </AppText>
        <AppText variant="small" color={busy ? colors.ink : colors.purpleSoft}>
          {busy
            ? 'Você atingiu o limite do seu plano. Seus orçamentos ficam pausados até liberar uma vaga.'
            : 'Novos pedidos da sua região aparecem aqui. Os mais bem avaliados recebem primeiro.'}
        </AppText>
      </Sticker>

      <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
        <Chip label={orders.data?.length ? `Novos (${orders.data.length})` : 'Novos'} selected={section === 'received'} onPress={() => setSection('received')} />
        <Chip label="Orçamentos" selected={section === 'quotes'} onPress={() => setSection('quotes')} />
        <Chip label="Agenda" selected={section === 'schedule'} onPress={() => setSection('schedule')} />
      </View>

      {current.isLoading ? (
        <Loading />
      ) : current.error ? (
        <ErrorState error={current.error} onRetry={() => current.refetch()} />
      ) : section === 'received' ? (
        orders.data?.length ? (
          orders.data.map((o) => <AvailableOrderCard key={o.id} order={o} />)
        ) : (
          <EmptyState title="Nenhum pedido agora" message="Avisamos você assim que aparecer um pedido na sua região." />
        )
      ) : section === 'quotes' ? (
        quotes.data?.length ? (
          quotes.data.map((q) => <SentQuoteRow key={q.id} quote={q} />)
        ) : (
          <EmptyState title="Nenhum orçamento enviado" message="Os orçamentos que você mandar aparecem aqui, com a resposta do cliente." />
        )
      ) : all.length ? (
        <>
          <SectionHeader title={`Próximos (${upcoming.length})`} />
          {upcoming.length ? upcoming.map((b) => <BookingRow key={b.id} booking={b} />) : <AppText color={colors.muted}>Nenhum serviço marcado agora.</AppText>}
          {past.length > 0 && (
            <>
              <SectionHeader title={`Anteriores (${past.length})`} />
              {past.map((b) => (
                <BookingRow key={b.id} booking={b} />
              ))}
            </>
          )}
        </>
      ) : (
        <EmptyState title="Agenda vazia" message="Quando um cliente aceitar seu orçamento, o serviço aparece aqui." />
      )}
    </Screen>
  );
}

function SentQuoteRow({ quote: q }: { quote: MyQuote }) {
  const { icon: Icon, color } = categoryStyle(q.order.category.slug);
  const status = quoteStatusFor(q);
  return (
    <Pressable onPress={() => router.push(`/orders/${q.orderId}`)} accessibilityRole="button">
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ width: 44, height: 44, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={22} color={colors.ink} strokeWidth={2.5} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="h3">{q.order.category.name}</AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              Cliente: {q.order.client.name ?? 'Cliente do Lebre'}
            </AppText>
          </View>
          <AppText variant="h3" color={colors.purple}>
            {formatBRL(q.amountCents)}
          </AppText>
          <ChevronRight size={22} color={colors.ink} />
        </View>
        <AppText numberOfLines={2}>{q.order.description}</AppText>
        <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink }}>
          <AppText variant="small" color={colors.muted}>
            Seu orçamento · enviado {formatWhen(q.createdAt)} ({timeAgo(q.createdAt)})
          </AppText>
          <AppText variant="small">Início proposto: {formatWhen(q.proposedStartDate)}</AppText>
          {q.message ? <AppText numberOfLines={3}>“{q.message}”</AppText> : null}
        </View>
        <Badge label={status.label} color={status.color} icon={status.icon} />
      </Sticker>
    </Pressable>
  );
}
