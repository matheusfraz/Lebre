import { BOOKING_CAP, formatBRL, type MyQuote } from '@lebre/shared';
import { type Href, router, useFocusEffect } from 'expo-router';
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
import { useAvailableOrders, useMyQuotes } from '@/features/quotes/api';
import { AvailableOrderCard } from '@/features/quotes/components/AvailableOrderCard';
import { formatWhen, isDeleted, personFirstName, quoteStatusFor, timeAgo } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

type Section = 'received' | 'quotes' | 'schedule';

const ACTIVE = ['SCHEDULED', 'IN_PROGRESS'];

/**
 * The "Trabalho" tab, for professionals who take work (verified, subscription in good standing or free period):
 * new orders from the region, quotes sent and the schedule. A paused professional (no subscription) keeps it,
 * with only the schedule, until the services booked before are done.
 */
export function WorkScreen() {
  const { me } = useSession();
  const pro = me?.professional;
  if (pro?.working) return <Work />;
  if (pro && !pro.verifiedAt) return <VerificationNeeded />;
  if (pro && pro.activeJobs > 0) return <Work paused />;
  return <Locked />;
}

/**
 * A professional not approved yet: the tab says the documents come first, by where they stand. The button opens
 * the same verification screen as Perfil > Conta > Verificar identidade.
 */
function VerificationNeeded() {
  const { me, reloadMe } = useSession();
  const verification = me?.professional?.verification;
  // Under review: look again each time the tab opens, so the approval shows without pulling to refresh.
  useFocusEffect(
    useCallback(() => {
      if (verification?.status === 'PENDING') reloadMe();
    }, [verification?.status, reloadMe]),
  );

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

/** Reached by a link by a client, or by a paused professional with nothing booked: the tab itself is hidden then. */
function Locked() {
  const { me } = useSession();
  const pro = me?.professional;
  const content: { title: string; message: string; label: string; path: Href } = !pro
    ? {
        title: 'Só para profissionais',
        message: 'Cadastre-se como profissional para receber pedidos de clientes da sua região.',
        label: 'Quero trabalhar no Lebre',
        path: '/pro/become',
      }
    : {
        title: 'Sua assinatura não está ativa',
        message:
          'Pague a assinatura para voltar a aparecer para os clientes e receber pedidos. Seu perfil e suas avaliações continuam guardados.',
        label: 'Ver assinatura',
        path: '/pro/subscription',
      };
  return (
    <Screen>
      <AppText variant="h1">Trabalho</AppText>
      <EmptyState title={content.title} message={content.message} />
      <Button label={content.label} variant="secondary" onPress={() => router.push(content.path)} />
    </Screen>
  );
}

function Work({ paused = false }: { paused?: boolean }) {
  const { me } = useSession();
  const pro = me?.professional;
  const [section, setSection] = useState<Section>(paused ? 'schedule' : 'received');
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

      {paused ? (
        <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
          <AppText variant="h3">Assinatura inativa</AppText>
          <AppText variant="small">
            Você termina os serviços que já estavam marcados, mas não recebe pedidos novos. Pague a assinatura para voltar na hora.
          </AppText>
          <Button label="Ver assinatura" icon={CreditCard} compact onPress={() => router.push('/pro/subscription')} />
        </Sticker>
      ) : (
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

      {!paused && (
        <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
          <Chip
            label={orders.data?.length ? `Novos (${orders.data.length})` : 'Novos'}
            selected={section === 'received'}
            onPress={() => setSection('received')}
          />
          <Chip label="Orçamentos" selected={section === 'quotes'} onPress={() => setSection('quotes')} />
          <Chip label="Agenda" selected={section === 'schedule'} onPress={() => setSection('schedule')} />
        </View>
      )}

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
