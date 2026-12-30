import { type BookingDetail, formatBRL, LATE_TOLERANCE_MINUTES } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarCheck, MessageCircle, Phone, Star, Wrench, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { AppText, Button, ErrorState, Loading, PersonRow, StepsPage, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useOrder, useReopenOrder } from '@/features/orders/api';
import { OrderBrief } from '@/features/orders/components/OrderBrief';
import { ReopenButton } from '@/features/orders/components/ReopenButton';
import { isCurrentService, stepsOf } from '@/features/orders/service';
import { bookingStatusFor, daysUntilService, isDeleted, personFirstName, personName } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useBooking } from '../api';
import { FinishedService } from '../components/FinishedService';
import { CancelService } from '../components/CancelService';
import { Note } from '../components/Note';
import { ClientAnswer, GivenReview, MyReview, UnderWay } from '../components/ServiceProgress';
import { ServiceTicket } from '../components/ServiceTicket';
import { ShowCode, TypeCode } from '../components/StartCode';
import { useNow } from '../hooks';

/** A booked service, for both sides: the last three steps of the path of its order. */
export function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const booking = useBooking(id);
  // For the photo beside "Seu pedido" and to reopen it; without it the icon of the category shows.
  const order = useOrder(booking.data?.orderId ?? '', !!booking.data);
  const reopen = useReopenOrder();
  const [cancelling, setCancelling] = useState(false);
  const now = useNow();

  if (booking.isLoading || booking.error || !booking.data)
    return (
      <StepsPage title="Serviço">
        {booking.isLoading ? <Loading /> : <ErrorState error={booking.error} onRetry={() => booking.refetch()} />}
      </StepsPage>
    );

  const b = booking.data;
  const isPro = b.professionalId === me?.id;
  const otherPerson = isPro ? b.client : b.professional.user;
  // The other side deleted the account: the service stays in the history, shown as "Conta excluída", with no contact and no review.
  const gone = isDeleted(otherPerson);
  const first = gone ? '' : personFirstName(otherPerson);
  const phoneDigits = otherPerson.phone?.replace(/\D/g, '');

  const running = b.status === 'SCHEDULED';
  const fell = b.status === 'CANCELLED' || b.status === 'NO_SHOW';
  const booked = running && !b.startedAt;
  // The professional finished it and the client did not answer yet. Nobody cancels then.
  const waiting = running && !!b.completedByProAt;
  const canCancel = running && !waiting;
  const late = booked && now - new Date(b.scheduledStart).getTime() >= LATE_TOLERANCE_MINUTES * 60_000;

  // Its order ended with it. A reopened order goes on without this service, which is only its history.
  const over =
    fell &&
    !isPro &&
    !!order.data &&
    (order.data.status === 'CANCELLED' || order.data.status === 'EXPIRED') &&
    isCurrentService(order.data, b);

  const mine = b.reviews.find((r) => r.authorId === me?.id);
  const theirs = b.reviews.find((r) => r.authorId !== me?.id);
  // The client's review of a service still waiting is part of the answer (`ClientAnswer`).
  const canReview = !gone && (b.status === 'COMPLETED' || (waiting && isPro)) && !!b.reviewUntil && now < new Date(b.reviewUntil).getTime();
  const showReview = !!mine || canReview;

  const refresh = () => void booking.refetch();
  const openOrder = () => router.replace(`/orders/${b.orderId}`);
  const onReopenError = (e: Error) => {
    Alert.alert('Não deu certo', e.message);
    void order.refetch();
  };
  const cancelButton = (flat = false) => (
    <Button label="Cancelar serviço" variant={flat ? 'dangerOutline' : 'danger'} flat={flat} compact onPress={() => setCancelling(true)} />
  );

  const title = booked
    ? 'Serviço agendado'
    : waiting
      ? isPro
        ? 'Você terminou'
        : `${first || 'O profissional'} terminou`
      : running
        ? 'Serviço em andamento'
        : bookingStatusFor(b, !isPro).label;
  // For the client, once it ended, the review is what matters: the rest folds into one line.
  const finished = !isPro && (waiting || b.status === 'COMPLETED');
  const away = booked ? daysUntilService(b.scheduledStart) : undefined;

  return (
    <StepsPage
      title={b.order.category.name}
      steps={{
        labels: stepsOf(b.order.type),
        current: b.status === 'COMPLETED' ? 4 : b.startedAt ? 3 : 2,
        icon: fell ? X : booked ? CalendarCheck : running ? Wrench : Star,
        stopped: fell,
      }}
      onRefresh={() => booking.refetch()}
      refreshing={booking.isRefetching}
    >
      {canCancel && cancelling ? (
        <CancelService booking={b} isPro={isPro} other={first} late={late} onClose={() => setCancelling(false)} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <AppText variant="h2" style={{ flex: 1 }}>
              {title}
            </AppText>
            {away && <AppText color={colors.muted}>{away}</AppText>}
          </View>

          {finished && (
            <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
              {waiting && <ClientAnswer booking={b} onStale={refresh} />}
              {showReview && <MyReview booking={b} isPro={isPro} other={first} mine={mine} />}
              {theirs && (
                <>
                  <AppText variant="h3">{`A nota que ${first || 'o profissional'} te deu`}</AppText>
                  <GivenReview review={theirs} />
                </>
              )}
              {!waiting && !showReview && !theirs && <AppText color={colors.muted}>O prazo para avaliar este serviço acabou.</AppText>}
            </Sticker>
          )}

          <FinishedService booking={b} fold={finished}>
            <ServiceTicket booking={b} isPro={isPro}>
              {booked &&
                (isPro ? <TypeCode booking={b} other={first} onStale={refresh} /> : <ShowCode code={b.startCode ?? ''} other={first} />)}
              <>
                <PersonRow
                  name={personName(otherPerson, isPro ? 'Cliente' : 'Profissional')}
                  photoUrl={otherPerson.photoUrl}
                  deleted={gone}
                  value={formatBRL(b.quote.amountCents)}
                  onPress={gone ? undefined : () => router.push(isPro ? `/users/${b.clientId}` : `/professionals/${b.professionalId}`)}
                />
                {/* What was agreed, as the professional sent it, for both sides to check. */}
                {b.quote.message && !fell && <AppText>“{b.quote.message}”</AppText>}
                {running && !gone && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    {phoneDigits && (
                      <Button
                        label="Ligar"
                        icon={Phone}
                        variant="outline"
                        flat
                        compact
                        style={{ flexGrow: 1 }}
                        onPress={() => Linking.openURL(`tel:+${phoneDigits}`)}
                      />
                    )}
                    <Button
                      label="Conversar"
                      icon={MessageCircle}
                      variant="outline"
                      flat
                      compact
                      style={{ flexGrow: 1 }}
                      onPress={() => router.push(b.conversationId ? `/chats/${b.conversationId}` : '/chats')}
                    />
                  </View>
                )}
                {late && !isPro && (
                  <Note
                    title={`${first || 'O profissional'} não chegou?`}
                    text="Se preferir não esperar, cancele. Não conta na sua porcentagem."
                  >
                    {cancelButton(true)}
                  </Note>
                )}
                {running && !booked && !waiting && <UnderWay booking={b} isPro={isPro} other={first} onStale={refresh} />}
                {fell && <HowItEnded booking={b} meId={me?.id} other={first} />}
                {over && order.data && (
                  <ReopenButton
                    order={order.data}
                    loading={reopen.isPending}
                    onPress={() => reopen.mutate(b.orderId, { onSuccess: openOrder, onError: onReopenError })}
                  />
                )}
                {fell && !isPro && order.data && !over && (
                  <Button flat compact label="Ver o pedido" variant="outline" onPress={openOrder} />
                )}
              </>
              {!finished && showReview && <MyReview booking={b} isPro={isPro} other={first} mine={mine} />}
              {!finished && theirs && (
                <>
                  <AppText variant="h3">{isPro ? 'A nota que você recebeu' : `A nota que ${first || 'o profissional'} te deu`}</AppText>
                  <GivenReview review={theirs} />
                </>
              )}
            </ServiceTicket>

            <OrderBrief
              title={isPro ? 'Pedido do cliente' : 'Seu pedido'}
              orderId={b.orderId}
              description={b.order.description}
              categorySlug={b.order.category.slug}
              photoUrl={order.data?.photoUrls[0]}
            />
          </FinishedService>

          {booked && !isPro && (
            <AppText variant="small" color={colors.muted}>
              O pagamento é combinado direto com o profissional. O Lebre não cobra nada de você.
            </AppText>
          )}
          {canCancel && !(late && !isPro) && cancelButton()}
        </>
      )}
    </StepsPage>
  );
}

/** Who ended a service that did not happen, why, and on whom it weighs. */
function HowItEnded({ booking: b, meId, other }: { booking: BookingDetail; meId?: string; other: string }) {
  const weight = b.blamedId === meId ? 'Conta na sua porcentagem de serviços cumpridos.' : 'Não conta na sua porcentagem.';
  if (b.status === 'NO_SHOW')
    return <Note title="O código não foi digitado" text={`Sem o código, o serviço terminou às 23h59. ${weight}`} />;
  // Nobody cancelled it: the Lebre did, when it banned one of the two.
  if (!b.cancelledById)
    return <Note title="Serviço cancelado pelo Lebre" text={`Um de vocês não pôde continuar no aplicativo. ${weight}`} />;
  return (
    <Note
      title={b.cancelledById === meId ? 'Você cancelou' : `${other || 'A outra pessoa'} cancelou`}
      text={`${b.cancelReason ? `Motivo: ${b.cancelReason}\n` : ''}${weight}`}
    />
  );
}
