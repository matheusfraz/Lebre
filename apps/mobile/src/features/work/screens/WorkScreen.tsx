import { BOOKING_CAP, formatBRL, type MeProfessional, type MyQuote } from '@lebre/shared';
import { router, useFocusEffect } from 'expo-router';
import { Clock, CreditCard, IdCard, XCircle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  Loading,
  Screen,
  SectionHeader,
  Sticker,
  TicketCard,
} from '@/components';
import { useSession } from '@/features/auth/session';
import { useBookings } from '@/features/bookings/api';
import { BookingRow } from '@/features/bookings/components/BookingRow';
import { useAvailableOrders, useMyQuotes, useNearbyOrdersCount } from '@/features/quotes/api';
import { AvailableOrderCard } from '@/features/quotes/components/AvailableOrderCard';
import { RenewSubscriptionCard } from '@/features/subscription/components/RenewSubscriptionCard';
import { formatWhen, isDeleted, personFirstName, quoteStatusFor, timeAgo } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

type Section = 'received' | 'quotes' | 'schedule';

const ACTIVE = ['SCHEDULED', 'IN_PROGRESS'];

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
          title: 'Documentos em análise',
          message: 'Recebemos seus documentos. Você recebe um aviso assim que a análise terminar, e então os pedidos aparecem aqui.',
        }
      : verification?.status === 'REJECTED'
        ? {
            icon: XCircle,
            color: colors.category.coral,
            title: 'Não conseguimos aprovar seus documentos',
            message: 'Veja o motivo abaixo, corrija e envie de novo.',
            button: 'Enviar de novo',
          }
        : {
            icon: IdCard,
            color: colors.yellow,
            title: 'Verifique seus documentos',
            message:
              'Para usar a aba Trabalho e receber pedidos, envie seu CPF, uma foto do documento e uma selfie. Seu perfil aparece para os clientes depois da aprovação.',
            button: 'Verificar documentos',
          };
  const Icon = state.icon;

  return (
    <Screen onRefresh={reloadMe} refreshing={false}>
      <AppText variant="h1">Trabalho</AppText>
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
      {state.button && <Button label={state.button} icon={IdCard} onPress={() => router.push('/pro/verification')} />}
    </Screen>
  );
}

/** Reached by a link by a client: the tab itself is hidden for them. */
function ProfessionalsOnly() {
  return (
    <Screen>
      <AppText variant="h1">Trabalho</AppText>
      <EmptyState title="Só para profissionais" message="Cadastre-se como profissional para receber pedidos de clientes da sua região." />
      <Button label="Quero trabalhar no Lebre" variant="secondary" onPress={() => router.push('/pro/become')} />
    </Screen>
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
    <Screen onRefresh={refresh} refreshing={current.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="h1">Trabalho</AppText>
        <IconButton icon={CreditCard} label="Assinatura" size={48} onPress={() => router.push('/pro/subscription')} />
      </View>

      {!paused && (
        <Sticker color={busy ? colors.category.coral : colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
          <Badge
            label={busy ? 'Ocupado' : 'Disponível'}
            color={busy ? colors.white : colors.category.mint}
            dotColor={busy ? colors.danger : colors.success}
          />
          <AppText variant="h2" color={busy ? colors.ink : colors.white}>
            {active} de {cap} serviços em andamento
          </AppText>
          <AppText variant="small" color={busy ? colors.ink : colors.purpleSoft}>
            {busy
              ? 'Você atingiu o limite do seu plano. Seus orçamentos ficam pausados até liberar uma vaga.'
              : 'Novos pedidos da sua região aparecem aqui. Os mais bem avaliados recebem primeiro.'}
          </AppText>
        </Sticker>
      )}

      <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
        <Chip
          label={received.length ? `Novos (${received.length})` : 'Novos'}
          selected={section === 'received'}
          onPress={() => setSection('received')}
        />
        <Chip label="Orçamentos" selected={section === 'quotes'} onPress={() => setSection('quotes')} />
        <Chip label="Agenda" selected={section === 'schedule'} onPress={() => setSection('schedule')} />
      </View>

      {paused && section === 'received' && <RenewSubscriptionCard professional={pro} nearby={nearby.data} />}

      {current.isLoading ? (
        <Loading />
      ) : current.error ? (
        <ErrorState error={current.error} onRetry={() => current.refetch()} />
      ) : section === 'received' ? (
        received.length ? (
          <>
            {direct.length > 0 && (
              <SectionHeader title={paused ? 'Chegaram antes e esperam sua resposta' : `Enviados direto para você (${direct.length})`} />
            )}
            {direct.map((o) => (
              <AvailableOrderCard key={o.id} order={o} />
            ))}
            {direct.length > 0 && open.length > 0 && <SectionHeader title={`Abertos na sua região (${open.length})`} />}
            {open.map((o) => (
              <AvailableOrderCard key={o.id} order={o} />
            ))}
          </>
        ) : paused ? null : (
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
          {upcoming.length ? (
            upcoming.map((b) => <BookingRow key={b.id} booking={b} />)
          ) : (
            <AppText color={colors.muted}>Nenhum serviço marcado agora.</AppText>
          )}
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
  const status = quoteStatusFor(q);
  return (
    <TicketCard
      category={q.order.category}
      subtitle={`Enviado ${timeAgo(q.createdAt)}`}
      right={<AppText variant="h3">{formatBRL(q.amountCents)}</AppText>}
      onPress={() => router.push(`/orders/${q.orderId}`)}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar name={q.order.client.name} photoUrl={q.order.client.photoUrl} size={32} deleted={isDeleted(q.order.client)} />
        <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }} color={isDeleted(q.order.client) ? colors.muted : undefined}>
          {personFirstName(q.order.client, 'Cliente do Lebre')}
        </AppText>
      </View>
      <AppText numberOfLines={2}>{q.order.description}</AppText>
      <View
        style={{
          gap: spacing.xs,
          padding: spacing.md,
          borderRadius: radius.sm,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: colors.ink,
        }}
      >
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
    </TicketCard>
  );
}
