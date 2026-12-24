import { BOOKING_CAP, formatBRL, type MeProfessional, type MyQuote } from '@lebre/shared';
import { router, useFocusEffect } from 'expo-router';
import { Clock, CreditCard, IdCard, XCircle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  CategoryIcon,
  EmptyState,
  ErrorState,
  FittedText,
  Loading,
  SectionHeader,
  SectionTabs,
  SlotsBar,
  Sticker,
  TabPage,
} from '@/components';
import { useSession } from '@/features/auth/session';
import { useBookings } from '@/features/bookings/api';
import { BookingList } from '@/features/bookings/components/BookingList';
import { useAvailableOrders, useMyQuotes, useNearbyOrdersCount } from '@/features/quotes/api';
import { AvailableOrderCard } from '@/features/quotes/components/AvailableOrderCard';
import { RenewSubscriptionCard } from '@/features/subscription/components/RenewSubscriptionCard';
import { formatWhen, isDeleted, personFirstName, quoteStatusFor, timeAgo } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

type Section = 'received' | 'quotes' | 'schedule';

const ACTIVE = ['SCHEDULED', 'IN_PROGRESS'];

/** What the hare says: whether orders can come in, and how many wait for an answer. */
function speechFor(received: number, busy: boolean, paused: boolean): string {
  if (paused) return received ? `Pausado\n${received} para responder` : 'Pausado por enquanto';
  if (busy) return 'Ocupado!\nSua agenda encheu';
  if (received) return received === 1 ? 'Disponível!\n1 pedido novo' : `Disponível!\n${received} pedidos novos`;
  return 'Disponível!\nNenhum pedido agora';
}

/**
 * The "Trabalho" tab of every professional: new orders from the region, quotes sent and the schedule. One without a
 * subscription (cancelled and over, not paid, free period over) keeps it with what they already had: "Novos" invites
 * them back and holds only the direct orders that came before.
 */
export function WorkScreen() {
  const { me, reloadMe } = useSession();
  // Look again each time the tab opens: the approval of the documents, or the last day of the subscription.
  useFocusEffect(useCallback(() => reloadMe(), [reloadMe]));
  const pro = me?.professional;
  if (!pro) return <ProfessionalsOnly />;
  if (!pro.verifiedAt) return <VerificationNeeded />;
  return <Work pro={pro} />;
}

/**
 * A professional not approved yet: the tab says the documents come first, by where they stand. The button opens
 * the same verification screen as Perfil > Conta > Verificar identidade.
 */
function VerificationNeeded() {
  const { me, reloadMe } = useSession();
  const verification = me?.professional?.verification;

  const state =
    verification?.status === 'PENDING'
      ? {
          icon: Clock,
          color: colors.purpleSoft,
          speech: 'Agora é só esperar!',
          title: 'Documentos em análise',
          message: 'Recebemos seus documentos. Você recebe um aviso assim que a análise terminar, e então os pedidos aparecem aqui.',
        }
      : verification?.status === 'REJECTED'
        ? {
            icon: XCircle,
            color: colors.category.coral,
            speech: 'Vamos tentar de novo?',
            title: 'Não conseguimos aprovar seus documentos',
            message: 'Veja o motivo abaixo, corrija e envie de novo.',
            button: 'Enviar de novo',
          }
        : {
            icon: IdCard,
            color: colors.white,
            speech: 'Falta pouco para começar!',
            title: 'Verifique seus documentos',
            message:
              'Para usar a aba Trabalho e receber pedidos, envie seu CPF, uma foto do documento e uma selfie. Seu perfil aparece para os clientes depois da aprovação.',
            button: 'Verificar documentos',
          };
  const Icon = state.icon;

  return (
    <TabPage page="work" title="Trabalho" speech={state.speech} overlap={44} onRefresh={reloadMe} refreshing={false}>
      <Sticker color={state.color} contentStyle={{ padding: spacing.xl, gap: spacing.sm, alignItems: 'center' }}>
        <Icon size={40} color={colors.ink} strokeWidth={2.25} />
        <AppText variant="h2" center>
          {state.title}
        </AppText>
        <AppText center>{state.message}</AppText>
        {verification?.status === 'REJECTED' && verification.reason && (
          <AppText center style={{ fontWeight: '700' }}>
            “{verification.reason}”
          </AppText>
        )}
      </Sticker>
      {state.button && <Button label={state.button} icon={IdCard} variant="secondary" onPress={() => router.push('/pro/verification')} />}
    </TabPage>
  );
}

/** Reached by a link by a client: the tab itself is hidden for them. */
function ProfessionalsOnly() {
  return (
    <TabPage page="work" title="Trabalho" speech="Bora trabalhar no Lebre?" overlap={44}>
      <Sticker contentStyle={{ paddingHorizontal: spacing.lg }}>
        <EmptyState title="Só para profissionais" message="Cadastre-se como profissional para receber pedidos de clientes da sua região." />
      </Sticker>
      <Button label="Quero trabalhar no Lebre" variant="secondary" onPress={() => router.push('/pro/become')} />
    </TabPage>
  );
}

function Work({ pro }: { pro: MeProfessional }) {
  const paused = !pro.working;
  const { reloadMe } = useSession();
  const [section, setSection] = useState<Section>('received');
  const orders = useAvailableOrders();
  const quotes = useMyQuotes();
  const bookings = useBookings('professional');
  const nearby = useNearbyOrdersCount(paused);
  // The tabs stay mounted, so coming back to this one would show the list as it was: an order may have come in meanwhile.
  const refetchOrders = orders.refetch;
  useFocusEffect(useCallback(() => void refetchOrders(), [refetchOrders]));
  // The list read while the subscription was active may still have open orders: they no longer count.
  const received = orders.data?.filter((o) => !paused || o.type === 'DIRECT') ?? [];
  const direct = received.filter((o) => o.type === 'DIRECT');
  const open = received.filter((o) => o.type !== 'DIRECT');

  const busy = pro.status === 'BUSY';
  const active = bookings.data?.filter((b) => ACTIVE.includes(b.status)).length ?? 0;
  const cap = BOOKING_CAP[pro.plan];
  // Every service a client confirmed: the next ones first (soonest on top), then the past ones (latest on top).
  const all = bookings.data ?? [];
  const upcoming = all.filter((b) => ACTIVE.includes(b.status)).sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
  const past = all.filter((b) => !ACTIVE.includes(b.status)).sort((a, b) => b.scheduledStart.localeCompare(a.scheduledStart));
  const current = section === 'received' ? orders : section === 'quotes' ? quotes : bookings;

  const refresh = () => {
    reloadMe();
    return Promise.all([orders.refetch(), quotes.refetch(), bookings.refetch()]);
  };

  return (
    <TabPage
      page="work"
      title="Trabalho"
      overlap={44}
      speech={orders.data && speechFor(received.length, busy, paused)}
      speechDot={paused ? colors.subtle : busy ? colors.danger : colors.success}
      onRefresh={refresh}
      refreshing={current.isRefetching}
    >
      <CapacityCard active={active} cap={cap} busy={busy} paused={paused} />
      <SectionTabs
        look="line"
        value={section}
        onChange={setSection}
        tabs={[
          { value: 'received', label: 'Novos', count: received.length },
          { value: 'quotes', label: 'Orçamentos' },
          { value: 'schedule', label: 'Agenda' },
        ]}
      />

      {paused && section === 'received' && <RenewSubscriptionCard professional={pro} nearby={nearby.data} />}

      {current.isLoading ? (
        <Loading />
      ) : current.error ? (
        <ErrorState error={current.error} onRetry={() => current.refetch()} />
      ) : section === 'received' ? (
        received.length ? (
          <>
            {direct.length > 0 && paused && <SectionHeader title="Chegaram antes e esperam sua resposta" />}
            {direct.map((o) => (
              <AvailableOrderCard key={o.id} order={o} />
            ))}
            {open.length > 0 && <SectionHeader title="Abertos na sua região" />}
            {open.map((o) => (
              <AvailableOrderCard key={o.id} order={o} />
            ))}
          </>
        ) : paused ? null : (
          <EmptyState title="Nenhum pedido agora" message="Avisamos você assim que aparecer um pedido na sua região." />
        )
      ) : section === 'quotes' ? (
        quotes.data?.length ? (
          quotes.data.map((q) => <SentQuoteCard key={q.id} quote={q} />)
        ) : (
          <EmptyState title="Nenhum orçamento enviado" message="Os orçamentos que você mandar aparecem aqui, com a resposta do cliente." />
        )
      ) : all.length ? (
        <>
          <SectionHeader title={`Próximos (${upcoming.length})`} />
          {upcoming.length ? <BookingList bookings={upcoming} /> : <AppText color={colors.muted}>Nenhum serviço marcado agora.</AppText>}
          {past.length > 0 && (
            <>
              <SectionHeader title={`Anteriores (${past.length})`} />
              <BookingList bookings={past} />
            </>
          )}
        </>
      ) : (
        <EmptyState title="Agenda vazia" message="Quando um cliente aceitar seu orçamento, o serviço aparece aqui." />
      )}
    </TabPage>
  );
}

/** The services under way against the limit of the plan, and the way to the subscription. */
function CapacityCard({ active, cap, busy, paused }: { active: number; cap: number; busy: boolean; paused: boolean }) {
  return (
    <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="h3" style={{ flex: 1 }}>
          Serviços em andamento
        </AppText>
        <AppText variant="h3">
          {active} de {cap}
        </AppText>
      </View>
      <SlotsBar filled={active} total={cap} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
          {paused
            ? 'Pedidos novos estão pausados.'
            : busy
              ? 'Você chegou ao limite do seu plano. Seus orçamentos ficam pausados até liberar uma vaga.'
              : 'Quem tem nota maior recebe antes.'}
        </AppText>
        <Pressable
          onPress={() => router.push('/pro/subscription')}
          accessibilityRole="button"
          hitSlop={12}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, opacity: pressed ? 0.6 : 1 })}
        >
          <CreditCard size={17} color={colors.purpleDark} strokeWidth={2.5} />
          <FittedText variant="label" color={colors.purpleDark}>
            Assinatura
          </FittedText>
        </Pressable>
      </View>
    </Sticker>
  );
}

/** A quote sent, with the client's answer. */
function SentQuoteCard({ quote: q }: { quote: MyQuote }) {
  const status = quoteStatusFor(q);
  const { client, category } = q.order;
  return (
    <Pressable
      onPress={() => router.push(`/orders/${q.orderId}`)}
      accessibilityRole="button"
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <Sticker shadow={false} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CategoryIcon slug={category.slug} />
          <View style={{ flex: 1 }}>
            <AppText variant="h3" numberOfLines={1}>
              {category.name}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              Enviado {timeAgo(q.createdAt)}
            </AppText>
          </View>
          <AppText variant="h2">{formatBRL(q.amountCents)}</AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar name={client.name} photoUrl={client.photoUrl} size={32} round deleted={isDeleted(client)} />
          <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }} color={isDeleted(client) ? colors.muted : undefined}>
            {personFirstName(client, 'Cliente do Lebre')}
          </AppText>
        </View>
        <AppText numberOfLines={2}>{q.order.description}</AppText>
        <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.sm, backgroundColor: colors.lavender }}>
          <AppText variant="small" style={{ fontWeight: '700' }}>
            Início proposto: {formatWhen(q.proposedStartDate)}
          </AppText>
          {q.message ? (
            <AppText variant="small" numberOfLines={3}>
              “{q.message}”
            </AppText>
          ) : null}
        </View>
        <Badge label={status.label} color={status.color} icon={status.icon} />
      </Sticker>
    </Pressable>
  );
}
