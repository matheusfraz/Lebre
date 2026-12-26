import { formatBRL } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarCheck, CalendarClock, CircleX, type LucideIcon, MapPin, MessageCircle, Phone, Star, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Loading, PersonRow, StepsPage, Sticker, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { useOrder } from '@/features/orders/api';
import { OrderBrief } from '@/features/orders/components/OrderBrief';
import { stepsOf } from '@/features/orders/service';
import { bookingStatusFor, formatSchedule, isDeleted, personFirstName, personName } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useBooking, useCancelBooking } from '../api';
import { ServiceProgress } from '../components/ServiceProgress';

/** A booked service, for both sides: the last two steps of the path of its order. */
export function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const booking = useBooking(id);
  // For the photo beside "Seu pedido"; without it the icon of the category shows.
  const order = useOrder(booking.data?.orderId ?? '', !!booking.data);
  const cancel = useCancelBooking(id);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');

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
  const other = {
    name: personName(otherPerson, isPro ? 'Cliente' : 'Profissional'),
    first: gone ? '' : personFirstName(otherPerson),
    phone: otherPerson.phone,
    photoUrl: otherPerson.photoUrl,
  };
  const booked = b.status === 'SCHEDULED';
  const fell = b.status === 'CANCELLED' || b.status === 'NO_SHOW';
  // Once the professional finished it, it is completed or missed, no longer cancelled.
  const canCancel = !isPro && booked && !b.completedByProAt && !b.notDoneAt;
  // The admin saw that the professional went: they can review the client who said otherwise.
  const wronged = b.status === 'NO_SHOW' && b.noShow?.status === 'DISMISSED';
  const reviewed = b.reviews.some((r) => r.authorId === me?.id);
  const clientCancelled = b.status === 'CANCELLED' && b.cancelledById === b.clientId;
  // After a completed job both sides review; if the client cancelled a booked service, the professional can review them.
  // Each side has 7 days (reviewUntil) to review; the stars stay hidden until both reviewed or the time ends.
  const reviewOpen = !!b.reviewUntil && Date.now() < new Date(b.reviewUntil).getTime();
  const canReview = (b.status === 'COMPLETED' || (isPro && (clientCancelled || wronged))) && reviewOpen && !gone;
  const theirReview = b.reviews.find((r) => r.authorId !== me?.id);
  const phoneDigits = other.phone?.replace(/\D/g, '');
  const { address } = b.order;
  const review = (stars?: number) =>
    router.push({ pathname: '/reviews/[bookingId]', params: { bookingId: b.id, ...(stars && { stars: String(stars) }) } });

  return (
    <StepsPage
      title={b.order.category.name}
      steps={{
        labels: stepsOf(b.order.type),
        current: b.status === 'COMPLETED' ? 3 : 2,
        icon: fell ? X : booked ? CalendarCheck : Star,
        stopped: fell,
      }}
      onRefresh={() => booking.refetch()}
      refreshing={booking.isRefetching}
    >
      <AppText variant="h2">{bookingStatusFor(b, !isPro).label}</AppText>

      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <PersonRow
          name={other.name}
          photoUrl={other.photoUrl}
          deleted={gone}
          value={formatBRL(b.quote.amountCents)}
          onPress={gone ? undefined : () => router.push(isPro ? `/users/${b.clientId}` : `/professionals/${b.professionalId}`)}
        />
        {/* What was agreed, as the professional sent it, for both sides to check. */}
        {b.quote.message && <AppText>“{b.quote.message}”</AppText>}
        {/* The title already says the day while the service is only booked. */}
        {(!booked || b.completedByProAt) && <Fact icon={CalendarClock}>{`Agendado para ${formatSchedule(b.scheduledStart)}`}</Fact>}
        {isPro && (
          <Fact icon={MapPin}>
            {[address.text && `${address.text}${address.complement ? ` (${address.complement})` : ''}`, address.neighborhood, address.city]
              .filter(Boolean)
              .join(', ')}
          </Fact>
        )}
        {booked && !gone && (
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
        <ServiceProgress booking={b} isPro={isPro} other={other.first} onStale={() => void booking.refetch()} />

        {canReview && !reviewed && (
          <View style={{ gap: spacing.md, borderTopWidth: 2, borderColor: colors.purpleSoft, paddingTop: spacing.md }}>
            <AppText variant="h3" center>
              {isPro ? `Como foi atender ${other.first || 'o cliente'}?` : 'Como foi o serviço?'}
            </AppText>
            <Stars size={36} onPress={review} />
            <Button label={isPro ? 'Avaliar o cliente' : 'Avaliar o serviço'} variant="secondary" flat compact onPress={() => review()} />
            <AppText variant="small" color={colors.muted} center>
              {b.otherReviewed ? `${other.first} já avaliou. A nota aparece quando você avaliar também. ` : ''}
              Prazo para avaliar: até {formatSchedule(b.reviewUntil!)}
            </AppText>
          </View>
        )}
        {reviewed && (
          <Badge
            label={
              !theirReview && reviewOpen
                ? `Avaliação enviada. A nota de ${other.first} aparece quando avaliar também.`
                : 'Avaliação enviada. Obrigado!'
            }
            color={colors.category.mint}
          />
        )}
      </Sticker>

      {b.status === 'CANCELLED' && b.cancelReason && (
        <Sticker shadow={false} color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">
            {b.cancelledById === me?.id ? 'Você cancelou o serviço' : `${other.first || 'A outra parte'} cancelou o serviço`}
          </AppText>
          <AppText>Motivo: {b.cancelReason}</AppText>
          {b.cancelledAt && <AppText variant="small">{formatSchedule(b.cancelledAt)}</AppText>}
        </Sticker>
      )}

      {theirReview && (
        <Sticker shadow={false} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
          <AppText variant="h3">{isPro ? 'A nota que o cliente deu' : 'A nota que o profissional deu'}</AppText>
          <Stars size={24} value={theirReview.stars} />
        </Sticker>
      )}

      <OrderBrief
        title={isPro ? 'Pedido do cliente' : 'Seu pedido'}
        orderId={b.orderId}
        description={b.order.description}
        categorySlug={b.order.category.slug}
        address={address}
        photoUrl={order.data?.photoUrls[0]}
      />

      {booked && (
        <AppText variant="small" color={colors.muted}>
          {isPro
            ? 'Quando você concluir, o cliente tem 3 dias para conferir. Depois o serviço se encerra sozinho.'
            : 'O pagamento é combinado direto com o profissional. O Lebre não cobra nada de você.'}
        </AppText>
      )}

      {canCancel && !cancelling && <Button label="Cancelar serviço" variant="danger" compact onPress={() => setCancelling(true)} />}
      {canCancel && cancelling && (
        <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <AppText variant="h3">Cancelar o serviço?</AppText>
          <AppText variant="small">
            {other.first || 'O profissional'} já reservou esse horário para você. O cancelamento fica no seu histórico, aparece para os
            profissionais nos seus próximos pedidos, e {other.first || 'ele'} pode te avaliar.
          </AppText>
          <TextField
            label="Motivo do cancelamento"
            placeholder="Ex: precisei viajar de última hora"
            multiline
            value={reason}
            onChangeText={setReason}
            maxLength={300}
          />
          {cancel.error && <AppText color={colors.danger}>{cancel.error.message}</AppText>}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Voltar" variant="outline" compact style={{ flex: 1 }} onPress={() => setCancelling(false)} />
            <Button
              label="Cancelar serviço"
              icon={CircleX}
              compact
              style={{ flex: 1 }}
              disabled={reason.trim().length < 3}
              loading={cancel.isPending}
              onPress={() => cancel.mutate(reason.trim(), { onSuccess: () => setCancelling(false) })}
            />
          </View>
        </Sticker>
      )}
    </StepsPage>
  );
}

function Fact({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Icon size={18} color={colors.muted} strokeWidth={2.5} style={{ marginTop: 2 }} />
      <AppText style={{ flex: 1, fontWeight: '600' }}>{children}</AppText>
    </View>
  );
}

/** Five stars: a grade already given, or empty ones to tap and give one. */
function Stars({ size, value = 0, onPress }: { size: number; value?: number; onPress?: (stars: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, justifyContent: onPress ? 'center' : 'flex-start' }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const star: ReactNode = <Star size={size} color={colors.ink} fill={n <= value ? colors.yellow : colors.white} strokeWidth={2} />;
        return onPress ? (
          <Pressable key={n} onPress={() => onPress(n)} accessibilityRole="button" accessibilityLabel={`${n} estrelas`} hitSlop={3}>
            {star}
          </Pressable>
        ) : (
          <View key={n}>{star}</View>
        );
      })}
    </View>
  );
}
