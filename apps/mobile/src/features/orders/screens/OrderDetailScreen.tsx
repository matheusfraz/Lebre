import { MAX_QUOTES_PER_ORDER } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Bell, RefreshCw, Send, Users } from 'lucide-react-native';
import { Alert, View } from 'react-native';
import { AppText, Avatar, Button, ErrorState, Header, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useAcceptQuote, useQuotes, useRejectQuote } from '@/features/quotes/api';
import { ClientCancellations, ClientHeader } from '@/features/quotes/components/AvailableOrderCard';
import { QuoteCard } from '@/features/quotes/components/QuoteCard';
import {
  directDeadline,
  firstName,
  formatWhen,
  isDeleted,
  orderStatusFor,
  orderStatusForPro,
  personName,
  serviceFell,
  timeAgo,
  timeLeft,
} from '@/lib/format';
import { RenewSubscriptionCard } from '@/features/subscription/components/RenewSubscriptionCard';
import { colors, spacing } from '@/theme';
import { useDemandAlert, useOpenToAll, useOrder, useRenewOrder } from '../api';
import { CancelOrderBox } from '../components/CancelOrderBox';
import { DeclineOrderBox } from '../components/DeclineOrderBox';
import { OrderInfo } from '../components/OrderInfo';
import { PhotoGallery } from '../components/PhotoGallery';

export function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const order = useOrder(id);
  const isOwner = !!order.data && order.data.clientId === me?.id;
  const quotes = useQuotes(id, isOwner);
  const accept = useAcceptQuote(id);
  const reject = useRejectQuote(id);
  const renew = useRenewOrder();
  const alert = useDemandAlert();
  const openToAll = useOpenToAll();

  if (order.isLoading)
    return (
      <Screen>
        <Header />
        <Loading />
      </Screen>
    );
  if (order.error || !order.data)
    return (
      <Screen>
        <Header />
        <ErrorState error={order.error} onRetry={() => order.refetch()} />
      </Screen>
    );

  const o = order.data;
  // The client sees the order's progress; a professional sees where their own quote stands.
  const status = isOwner ? orderStatusFor(o) : orderStatusForPro(o);
  const direct = o.type === 'DIRECT';
  const directWaiting = direct && o.status === 'OPEN';
  const directExpired = direct && o.status === 'EXPIRED';
  const targetGone = isDeleted(o.targetProfessional?.user);
  // First name of the professional a direct order went to; a deleted account has none.
  const targetFirst = (!targetGone && firstName(o.targetProfessional?.user.name)) || 'O profissional';
  const openish = o.status === 'OPEN' || o.status === 'NEGOTIATING';
  const quoteList = quotes.data ?? [];
  // Refused, withdrawn, with a time that passed or whose service did not happen: still listed, but the order waits for others.
  const activeQuotes = quoteList.filter((q) => ['SENT', 'PAUSED', 'ACCEPTED'].includes(q.status) && !serviceFell(q)).length;
  const noQuotes = isOwner && openish && !quotes.isLoading && activeQuotes === 0;
  const stale = noQuotes && Date.now() - new Date(o.waveStartedAt ?? o.createdAt).getTime() > 2 * 3_600_000;

  // The order may have changed meanwhile (quote withdrawn, order expired): say why, and read it again.
  const onError = (e: Error) => {
    Alert.alert('Não deu certo', e.message);
    void order.refetch();
    void quotes.refetch();
  };

  async function onAccept(quoteId: string) {
    const booking = await accept.mutateAsync(quoteId).catch((e: Error) => {
      onError(e);
      return null;
    });
    if (booking) router.replace(`/bookings/${booking.id}`);
  }

  return (
    <Screen onRefresh={() => Promise.all([order.refetch(), quotes.refetch()])} refreshing={order.isRefetching}>
      <Header title={o.category.name} />

      <Sticker color={status.color} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 }}>
            {status.icon && <status.icon size={22} color={colors.ink} strokeWidth={2.5} />}
            <AppText variant="h3" style={{ flexShrink: 1 }}>
              {status.label}
            </AppText>
          </View>
          <AppText variant="small">{timeAgo(o.createdAt)}</AppText>
        </View>
        {isOwner && openish && o.type === 'OPEN' && (
          <AppText variant="small">
            {activeQuotes} de {MAX_QUOTES_PER_ORDER} orçamentos recebidos{o.expiresAt ? ` · ${timeLeft(o.expiresAt)}` : ''}
          </AppText>
        )}
        {isOwner && directWaiting && o.expiresAt && <AppText variant="small">Prazo para responder: {timeLeft(o.expiresAt)}</AppText>}
      </Sticker>

      {isOwner && direct && o.targetProfessional && (
        <Sticker contentStyle={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={o.targetProfessional.user.name} photoUrl={o.targetProfessional.user.photoUrl} size={48} deleted={targetGone} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color={colors.muted}>
              PEDIDO DIRETO PARA
            </AppText>
            <AppText variant="h3" color={targetGone ? colors.muted : undefined}>
              {personName(o.targetProfessional.user)}
            </AppText>
          </View>
          {!targetGone && (
            <Button
              label="Perfil"
              compact
              variant="outline"
              onPress={() => router.push(`/professionals/${o.targetProfessional!.userId}`)}
            />
          )}
        </Sticker>
      )}

      {!isOwner && o.client && (
        <Sticker contentStyle={{ padding: spacing.lg }}>
          <ClientHeader client={o.client} rating={o.clientRating} />
        </Sticker>
      )}

      <SectionHeader title={isOwner ? 'Seu pedido' : 'Detalhes do pedido'} />
      <OrderInfo order={o} quoteCount={isOwner ? activeQuotes : undefined} viewer={isOwner ? 'client' : 'professional'} />

      <SectionHeader title={o.photoUrls.length ? `Fotos (${o.photoUrls.length})` : 'Fotos'} />
      {o.photoUrls.length > 0 ? (
        <>
          <PhotoGallery photos={o.photoUrls} />
          <AppText variant="small" color={colors.muted}>
            Toque numa foto para ampliar.
          </AppText>
        </>
      ) : (
        <AppText variant="small" color={colors.muted}>
          {isOwner ? 'Você não enviou fotos neste pedido.' : 'O cliente não enviou fotos.'}
        </AppText>
      )}

      {!isOwner && !!o.clientCancellations && <ClientCancellations count={o.clientCancellations} />}
      {!isOwner && (
        <>
          {/* Without a subscription only a direct order that came before can still be answered. */}
          {!o.myQuote &&
            !o.declinedAt &&
            openish &&
            (me?.professional?.verifiedAt && !me.professional.working && !direct ? (
              <RenewSubscriptionCard professional={me.professional} />
            ) : (
              <Button label="Enviar orçamento" icon={Send} variant="secondary" onPress={() => router.push(`/pro/quote/${o.id}`)} />
            ))}
          {/* A direct order can also be refused, with a reason, so the client does not wait for the deadline. */}
          {directWaiting && !o.myQuote && o.targetProfessional?.userId === me?.id && <DeclineOrderBox orderId={o.id} />}
        </>
      )}

      {isOwner && quoteList.length > 0 && (
        <>
          <SectionHeader title="Orçamentos" />
          {quoteList.map((q) => (
            <QuoteCard
              key={q.id}
              quote={q}
              accepting={accept.isPending && accept.variables === q.id}
              actionsDisabled={accept.isPending || reject.isPending || !openish}
              onAccept={openish ? () => onAccept(q.id) : undefined}
              onReject={openish ? () => reject.mutate(q.id, { onError }) : undefined}
            />
          ))}
          <AppText variant="small" color={colors.muted}>
            O pagamento é combinado direto com o profissional. O Lebre não cobra nada de você.
          </AppText>
        </>
      )}

      {isOwner && directWaiting && (
        <Sticker color={colors.white} contentStyle={{ padding: spacing.lg, gap: 4 }}>
          <AppText variant="h3">Só {targetFirst} vê este pedido</AppText>
          <AppText variant="small" color={colors.muted}>
            O profissional tem {directDeadline} para responder. Se não responder a tempo, você poderá abrir o pedido para todos os
            profissionais.
          </AppText>
        </Sticker>
      )}

      {isOwner && noQuotes && !stale && !direct && (
        <Sticker color={colors.white} contentStyle={{ padding: spacing.lg, gap: 4 }}>
          <AppText variant="h3">Avisamos os profissionais da região</AppText>
          <AppText variant="small" color={colors.muted}>
            Os orçamentos chegam por notificação. Normalmente leva alguns minutos.
          </AppText>
        </Sticker>
      )}

      {o.declinedAt && o.declineReason && (
        <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">{isOwner ? `${targetFirst} recusou o pedido` : 'Você recusou este pedido'}</AppText>
          <AppText>Motivo: {o.declineReason}</AppText>
          <AppText variant="small">{formatWhen(o.declinedAt)}</AppText>
        </Sticker>
      )}

      {isOwner && directExpired && (
        <>
          <SectionHeader
            title={!o.declinedAt && o.deadlineMissedAt ? `${targetFirst} não respondeu a tempo` : 'Mande para outros profissionais'}
          />
          <AppText color={colors.muted}>O que você quer fazer com o pedido?</AppText>
          <Button
            label="Abrir para todos os profissionais"
            icon={Users}
            variant="secondary"
            loading={openToAll.isPending}
            onPress={() => openToAll.mutate(o.id, { onError })}
          />
          <CancelOrderBox orderId={o.id} variant="outline" />
        </>
      )}

      {isOwner && !direct && (stale || o.status === 'EXPIRED') && (
        <>
          <SectionHeader title={o.status === 'EXPIRED' ? 'Pedido expirado' : 'Ainda sem orçamentos'} />
          <AppText color={colors.muted}>Algumas ideias para receber respostas:</AppText>
          {o.status === 'EXPIRED' && !o.renewed && (
            <Button
              label="Renovar por mais 3 dias"
              icon={RefreshCw}
              variant="secondary"
              loading={renew.isPending}
              onPress={() => renew.mutate(o.id, { onError })}
            />
          )}
          <Button
            label="Melhorar a descrição ou trocar a categoria"
            variant="outline"
            onPress={() => router.push({ pathname: '/orders/new', params: { categoryId: o.category.id } })}
          />
          <Button
            label={alert.isSuccess ? 'Vamos te avisar' : 'Me avise quando houver profissional'}
            icon={Bell}
            variant="outline"
            disabled={alert.isSuccess}
            loading={alert.isPending}
            onPress={() => alert.mutate(o.id, { onError })}
          />
        </>
      )}

      {isOwner && openish && <CancelOrderBox orderId={o.id} variant={directWaiting ? 'outline' : 'danger'} />}

      {o.status === 'CANCELLED' && o.cancelReason && (
        <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">{isOwner ? 'Você cancelou este pedido' : 'O cliente cancelou este pedido'}</AppText>
          <AppText>Motivo: {o.cancelReason}</AppText>
        </Sticker>
      )}
    </Screen>
  );
}
