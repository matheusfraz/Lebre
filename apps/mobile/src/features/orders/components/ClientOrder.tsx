import { MAX_QUOTES_PER_ORDER, type OrderDetail } from '@lebre/shared';
import { Redirect, router } from 'expo-router';
import { Bell, CalendarCheck, Handshake, Hourglass, type LucideIcon, RefreshCw, UserRound, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText, Button, ConfirmModal, Loading, PersonRow, StepsPage, Sticker } from '@/components';
import { useBookings } from '@/features/bookings/api';
import { useAcceptQuote, useDismissQuotes, useQuotes, useRejectQuote } from '@/features/quotes/api';
import { isActiveQuote, QuoteCard } from '@/features/quotes/components/QuoteCard';
import { firstName, formatClock, isDeleted, personName, timeAgo, timeLeft, wantedBy } from '@/lib/format';
import { border, colors, spacing } from '@/theme';
import { useDemandAlert, useOpenToAll, useRenewOrder } from '../api';
import { serviceOf, stepsOf } from '../service';
import { CancelOrderBox } from './CancelOrderBox';
import { OrderBrief } from './OrderBrief';

interface ClientOrderProps {
  order: OrderDetail;
  refetch: () => Promise<unknown>;
  refreshing: boolean;
}

/**
 * An order as its client sees it, on the second step of the path: choosing among the quotes, or waiting for the answer
 * of the one professional it was sent to. From the accepted quote on, the screen of its service takes over.
 */
export function ClientOrder({ order: o, refetch, refreshing }: ClientOrderProps) {
  const quotes = useQuotes(o.id, true);
  const bookings = useBookings('client');
  const accept = useAcceptQuote(o.id);
  const reject = useRejectQuote(o.id);
  const dismiss = useDismissQuotes(o.id);
  const [dismissing, setDismissing] = useState(false);
  const openToAll = useOpenToAll();

  const direct = o.type === 'DIRECT';
  const looking = o.status === 'OPEN' || o.status === 'NEGOTIATING';
  const service = looking ? undefined : serviceOf(o.id, bookings.data ?? []);
  // Right after accepting, `onAccept` is already on its way there.
  if (service && !accept.isSuccess) return <Redirect href={`/bookings/${service.id}`} />;

  const list = quotes.data ?? [];
  const active = list.filter(isActiveQuote);
  // The refused ones of an open order are gone for good: only the answer to a direct order stays on the screen.
  const others = list.filter((q) => !isActiveQuote(q) && (direct || q.status !== 'REJECTED'));
  const full = !direct && looking && active.length >= MAX_QUOTES_PER_ORDER;
  // Its last day went by with nobody chosen.
  const pastDeadline = !!o.startBy && new Date(o.startBy).getTime() <= Date.now();
  const target = o.targetProfessional;
  const targetGone = isDeleted(target?.user);
  // First name of the professional a direct order went to; a deleted account has none.
  const name = (!targetGone && firstName(target?.user.name)) || 'O profissional';

  // The order may have changed meanwhile (quote withdrawn, order expired): say why, and read it again.
  const onError = (e: Error) => {
    Alert.alert('Não deu certo', e.message);
    void refetch();
    void quotes.refetch();
  };

  async function onAccept(quoteId: string) {
    const booking = await accept.mutateAsync(quoteId).catch((e: Error) => {
      onError(e);
      return null;
    });
    if (booking) router.replace(`/bookings/${booking.id}`);
  }

  const person = target && (
    <PersonRow
      name={personName(target.user, 'Profissional')}
      photoUrl={target.user.photoUrl}
      deleted={targetGone}
      onPress={targetGone ? undefined : () => router.push(`/professionals/${target.userId}`)}
    />
  );

  /** Where the order stands: the title, what goes beside it, and the main card. */
  function now(): { title: string; aside?: string; icon: LucideIcon; stopped?: boolean; card?: ReactNode } {
    if (o.status === 'CANCELLED')
      return {
        title: 'Você cancelou este pedido',
        icon: X,
        stopped: true,
        card: o.cancelReason && (
          <Card>
            <AppText>Motivo: {o.cancelReason}</AppText>
          </Card>
        ),
      };
    if (!looking && o.status !== 'EXPIRED') return { title: 'Serviço agendado', icon: CalendarCheck };
    if (direct && o.status === 'EXPIRED')
      return {
        title: o.declinedAt
          ? `${name} não pode atender`
          : o.deadlineMissedAt
            ? `${name} não respondeu a tempo`
            : pastDeadline && !list.some((q) => q.status === 'REJECTED')
              ? 'O prazo do pedido acabou'
              : `Você recusou o orçamento de ${name}`,
        icon: X,
        stopped: true,
        card: (
          <Card>
            {person}
            {o.declineReason && <AppText>“{o.declineReason}”</AppText>}
            <Button
              label="Abrir para todos"
              variant="secondary"
              flat
              compact
              loading={openToAll.isPending}
              onPress={() => openToAll.mutate(o.id, { onError })}
            />
            <AppText variant="small" color={colors.muted}>
              O mesmo pedido vai para os profissionais da região, sem você escrever de novo.
            </AppText>
          </Card>
        ),
      };
    if (direct && !active.length)
      return {
        title: `Esperando ${name}`,
        icon: Hourglass,
        card: (
          <Card>
            {person}
            {o.status === 'OPEN' && o.expiresAt && <Deadline from={o.waveStartedAt ?? o.createdAt} until={o.expiresAt} />}
            <AppText variant="small" color={colors.muted}>
              {o.status === 'OPEN'
                ? `Só ${name} vê este pedido. Sem resposta até lá, você pode abrir para todos.`
                : `Só ${name} vê este pedido.`}
            </AppText>
          </Card>
        ),
      };
    if (direct) return { title: `${name} respondeu`, aside: timeAgo(active[0].createdAt), icon: Handshake };
    if (o.status === 'EXPIRED') return { title: 'Pedido expirado', icon: X, stopped: true, card: <Ideas order={o} onError={onError} /> };
    const count = `${active.length} de ${MAX_QUOTES_PER_ORDER}`;
    if (active.length) return { title: 'Escolha um orçamento', aside: count, icon: Handshake };
    return {
      title: 'Esperando orçamentos',
      aside: count,
      icon: Hourglass,
      card: (
        <>
          <Card>
            <EmptyPlaces />
            <AppText>Já avisamos os profissionais da região. Quando chegar o primeiro orçamento, você já pode escolher.</AppText>
          </Card>
          {!!o.noQuoteStage && <Ideas order={o} onError={onError} />}
        </>
      ),
    };
  }

  const { title, aside, icon, stopped, card } = now();
  const quoteCard = (q: (typeof list)[number], shadow = false) => (
    <QuoteCard
      key={q.id}
      quote={q}
      direct={direct}
      shadow={shadow}
      accepting={accept.isPending && accept.variables === q.id}
      actionsDisabled={accept.isPending || reject.isPending || dismiss.isPending || !looking}
      onAccept={looking ? () => onAccept(q.id) : undefined}
      onReject={direct && looking ? () => reject.mutate(q.id, { onError }) : undefined}
    />
  );

  return (
    <StepsPage
      title={o.category.name}
      steps={{ labels: stepsOf(o.type), current: looking || stopped ? 1 : 2, icon, stopped }}
      onRefresh={() => Promise.all([refetch(), quotes.refetch()])}
      refreshing={refreshing}
    >
      {quotes.isLoading || (!looking && bookings.isLoading) ? (
        <Loading />
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <AppText variant="h2" style={{ flex: 1 }}>
              {title}
            </AppText>
            {aside && <AppText color={colors.muted}>{aside}</AppText>}
          </View>
          {card}
          {active.map((q, i) => quoteCard(q, i === 0))}
          {full && (
            <Button
              label="Não gostei de nenhum"
              variant="ghost"
              compact
              loading={dismiss.isPending}
              disabled={accept.isPending}
              onPress={() => setDismissing(true)}
            />
          )}
          {looking && active.length > 0 && (
            <AppText variant="small" color={colors.muted}>
              O pagamento é combinado direto com o profissional. O Lebre não cobra nada de você.
            </AppText>
          )}
          {others.map((q) => quoteCard(q))}
        </>
      )}
      <OrderBrief
        title="Seu pedido"
        orderId={o.id}
        description={o.description}
        categorySlug={o.category.slug}
        address={o.address}
        photoUrl={o.photoUrls[0]}
        wanted={looking ? wantedBy(o.startBy) : undefined}
      />
      {(looking || (direct && o.status === 'EXPIRED')) && <CancelOrderBox orderId={o.id} />}
      <ConfirmModal
        visible={dismissing}
        title={`Dispensar os ${MAX_QUOTES_PER_ORDER} orçamentos?`}
        message="Eles saem da lista e não voltam. O pedido vai para os outros profissionais da cidade."
        confirmLabel="Dispensar todos"
        cancelLabel="Voltar"
        onCancel={() => setDismissing(false)}
        onConfirm={() => {
          setDismissing(false);
          dismiss.mutate(undefined, { onError });
        }}
      />
    </StepsPage>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>{children}</Sticker>;
}

/** One place for each quote the order can still get. */
function EmptyPlaces() {
  return (
    <View
      style={{ flexDirection: 'row', justifyContent: 'space-between' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: MAX_QUOTES_PER_ORDER }, (_, i) => (
        <View
          key={i}
          style={{
            width: 46,
            height: 46,
            borderRadius: 23,
            borderWidth: 2.5,
            borderStyle: 'dashed',
            borderColor: '#B3A3F0',
            backgroundColor: colors.lavender,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <UserRound size={19} color="#9A8BD8" strokeWidth={2.4} />
        </View>
      ))}
    </View>
  );
}

/** Until when the professional can answer a direct order, with the time left in yellow. */
function Deadline({ from, until }: { from: string; until: string }) {
  const end = new Date(until).getTime();
  const total = end - new Date(from).getTime();
  const left = total > 0 ? Math.min(1, Math.max(0, (end - Date.now()) / total)) : 0;
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText style={{ flex: 1, fontWeight: '700' }}>Responde até {formatClock(until)}</AppText>
        <AppText variant="small" color={colors.muted}>
          {timeLeft(until)}
        </AppText>
      </View>
      <View
        style={{
          height: 14,
          borderRadius: 7,
          borderWidth: 2,
          borderColor: border.color,
          backgroundColor: colors.white,
          overflow: 'hidden',
        }}
      >
        <View style={{ height: '100%', width: `${left * 100}%`, backgroundColor: colors.yellow }} />
      </View>
    </View>
  );
}

/** No quotes for a while, or the order expired: what the client can do. */
function Ideas({ order: o, onError }: { order: OrderDetail; onError: (e: Error) => void }) {
  const renew = useRenewOrder();
  const alert = useDemandAlert();
  return (
    <Sticker shadow={o.status === 'EXPIRED'} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <AppText variant="h3">{o.status === 'EXPIRED' ? 'O que você quer fazer?' : 'Está demorando?'}</AppText>
      {o.status === 'EXPIRED' && !o.renewed && !!o.startWithinDays && (
        <AppText>Ao renovar, o prazo conta de novo: em até {o.startWithinDays} dias.</AppText>
      )}
      {o.status === 'EXPIRED' && !o.renewed && (
        <Button
          label="Renovar pedido"
          icon={RefreshCw}
          variant="secondary"
          flat
          compact
          loading={renew.isPending}
          onPress={() => renew.mutate(o.id, { onError })}
        />
      )}
      <Button
        label="Refazer com outra descrição"
        variant="outline"
        flat
        compact
        onPress={() => router.push({ pathname: '/orders/new', params: { categoryId: o.category.id } })}
      />
      <Button
        label={alert.isSuccess ? 'Vamos te avisar' : 'Me avise quando houver'}
        icon={Bell}
        variant="outline"
        flat
        compact
        disabled={alert.isSuccess}
        loading={alert.isPending}
        onPress={() => alert.mutate(o.id, { onError })}
      />
    </Sticker>
  );
}
