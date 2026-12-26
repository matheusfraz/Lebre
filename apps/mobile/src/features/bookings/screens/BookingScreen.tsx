import { formatBRL } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import {
  CalendarClock,
  CheckCircle2,
  CircleX,
  MapPin,
  MessageCircle,
  Phone,
  Play,
  Quote,
  Send,
  Star,
  TriangleAlert,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  ErrorState,
  Header,
  IconButton,
  Loading,
  Screen,
  SectionHeader,
  StatusSteps,
  Sticker,
  TextField,
} from '@/components';
import { useSession } from '@/features/auth/session';
import { bookingStatus, formatWhen, isDeleted, personFirstName, personName } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useBooking, useBookingAction, useCancelBooking, useReportIncident } from '../api';

const STEPS = ['Confirmado', 'Em serviço', 'Concluído'];

export function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const booking = useBooking(id);
  const action = useBookingAction(id);
  const incident = useReportIncident(id);
  const cancel = useCancelBooking(id);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');

  if (booking.isLoading)
    return (
      <Screen>
        <Header />
        <Loading />
      </Screen>
    );
  if (booking.error || !booking.data)
    return (
      <Screen>
        <Header />
        <ErrorState error={booking.error} onRetry={() => booking.refetch()} />
      </Screen>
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
  const step = b.status === 'COMPLETED' ? 3 : b.status === 'IN_PROGRESS' ? (b.completedByProAt ? 2 : 1) : 0;
  const ended = b.status === 'COMPLETED' || b.status === 'CANCELLED' || b.status === 'NO_SHOW';
  const late = b.status === 'SCHEDULED' && new Date(b.scheduledStart).getTime() < Date.now();
  const reviewed = b.reviews.some((r) => r.authorId === me?.id);
  const clientCancelled = b.status === 'CANCELLED' && b.cancelledById === b.clientId;
  // After a completed job both sides review; if the client cancelled a booked service, the professional can review them.
  // Each side has 7 days (reviewUntil) to review; the stars stay hidden until both reviewed or the time ends.
  const reviewOpen = !!b.reviewUntil && Date.now() < new Date(b.reviewUntil).getTime();
  const canReview = (b.status === 'COMPLETED' || (isPro && clientCancelled)) && reviewOpen && !gone;
  const theirReview = b.reviews.find((r) => r.authorId !== me?.id);
  const phoneDigits = other.phone?.replace(/\D/g, '');
  // The service may have changed meanwhile (cancelled by the other side): say why, and read it again.
  const onError = (e: Error) => {
    Alert.alert('Não deu certo', e.message);
    void booking.refetch();
  };

  return (
    <Screen onRefresh={() => booking.refetch()} refreshing={booking.isRefetching}>
      <Header title="Serviço" />

      <Sticker color={colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={other.name} photoUrl={other.photoUrl} size={60} deleted={gone} />
          <View style={{ flex: 1 }}>
            <AppText variant="h2" color={colors.white}>
              {other.name}
            </AppText>
            <AppText color={colors.purpleSoft}>{b.order.category.name}</AppText>
          </View>
          {!ended && !gone && (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {phoneDigits && (
                <IconButton
                  icon={Phone}
                  label="Ligar"
                  size={46}
                  color={colors.yellow}
                  onPress={() => Linking.openURL(`tel:+${phoneDigits}`)}
                />
              )}
              <IconButton
                icon={MessageCircle}
                label="Conversar"
                size={46}
                onPress={() => router.push(b.conversationId ? `/chats/${b.conversationId}` : '/chats')}
              />
            </View>
          )}
        </View>
        {b.status === 'NO_SHOW' || b.status === 'CANCELLED' ? (
          <Badge label={bookingStatus[b.status]} color={colors.category.coral} />
        ) : (
          <Sticker shadow={false} contentStyle={{ padding: spacing.md }}>
            <StatusSteps steps={STEPS} current={step} />
          </Sticker>
        )}
      </Sticker>

      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText color={colors.muted}>Valor combinado</AppText>
          <AppText variant="h2" color={colors.purple}>
            {formatBRL(b.quote.amountCents)}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <CalendarClock size={18} color={colors.ink} strokeWidth={2.5} />
          <AppText>{formatWhen(b.scheduledStart)}</AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MapPin size={18} color={colors.ink} strokeWidth={2.5} />
          <AppText style={{ flex: 1 }}>
            {b.order.address.text && `${b.order.address.text}${b.order.address.complement ? ` (${b.order.address.complement})` : ''} · `}
            {b.order.address.neighborhood}
          </AppText>
        </View>
      </Sticker>

      {/* The accepted quote as the professional sent it, so both sides can check what was agreed. */}
      <SectionHeader title={isPro ? 'Seu orçamento' : `Orçamento de ${other.first || 'o profissional'}`} />
      <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        {b.quote.message ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Quote size={20} color={colors.ink} fill={colors.yellow} strokeWidth={2} />
            <AppText style={{ flex: 1 }}>{b.quote.message}</AppText>
          </View>
        ) : (
          <AppText color={colors.muted}>
            {isPro
              ? 'Você não escreveu uma mensagem neste orçamento.'
              : `${other.first || 'O profissional'} não escreveu uma mensagem neste orçamento.`}
          </AppText>
        )}
        <View style={{ borderTopWidth: 2, borderColor: colors.ink, borderStyle: 'dashed', paddingTop: spacing.md, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Send size={16} color={colors.ink} strokeWidth={2.5} />
            <AppText variant="small">Enviado {formatWhen(b.quote.createdAt)}</AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} color={colors.ink} strokeWidth={2.5} />
            <AppText variant="small">Aceito {formatWhen(b.createdAt)}</AppText>
          </View>
          {b.quote.proposedStartDate !== b.scheduledStart && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CalendarClock size={16} color={colors.ink} strokeWidth={2.5} />
              <AppText variant="small">Início proposto {formatWhen(b.quote.proposedStartDate)}</AppText>
            </View>
          )}
        </View>
      </Sticker>

      <SectionHeader title={isPro ? 'Pedido do cliente' : 'Seu pedido'} />
      <AppText color={colors.muted}>{b.order.description}</AppText>

      {!ended && (
        <AppText variant="small" color={colors.muted}>
          {isPro
            ? 'Marque quando começar e quando terminar. O cliente confirma no app; se não confirmar em 7 dias, confirmamos automaticamente.'
            : 'O profissional marca quando começa e quando termina. Você confirma no final. O pagamento é combinado direto com ele.'}
        </AppText>
      )}

      {isPro && b.status === 'SCHEDULED' && (
        <Button
          label="Iniciar serviço"
          icon={Play}
          variant="secondary"
          loading={action.isPending}
          onPress={() => action.mutate('start', { onError })}
        />
      )}
      {isPro && b.status === 'IN_PROGRESS' && !b.completedByProAt && (
        <Button
          label="Marcar como concluído"
          icon={CheckCircle2}
          loading={action.isPending}
          onPress={() => action.mutate('done', { onError })}
        />
      )}
      {isPro && b.completedByProAt && b.status !== 'COMPLETED' && <Badge label="Aguardando confirmação do cliente" color={colors.yellow} />}

      {!isPro && b.completedByProAt && b.status !== 'COMPLETED' && (
        <Button
          label="Confirmar que terminou"
          icon={CheckCircle2}
          loading={action.isPending}
          onPress={() => action.mutate('confirm', { onError })}
        />
      )}
      {!isPro && late && (
        <>
          <SectionHeader title="O profissional não chegou?" />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label="Está atrasado"
              compact
              variant="outline"
              style={{ flex: 1 }}
              disabled={incident.isPending || incident.isSuccess}
              onPress={() => incident.mutate('LATE', { onError })}
            />
            <Button
              label="Não veio"
              icon={TriangleAlert}
              compact
              variant="outline"
              style={{ flex: 1 }}
              // Reported late first: they may still not show up at all.
              disabled={incident.isPending || (incident.isSuccess && incident.variables === 'NO_SHOW')}
              onPress={() => incident.mutate('NO_SHOW', { onError })}
            />
          </View>
          {incident.isSuccess && (
            <AppText variant="small" color={colors.muted}>
              Registramos. Obrigado por avisar.
            </AppText>
          )}
        </>
      )}

      {b.status === 'CANCELLED' && b.cancelReason && (
        <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">
            {b.cancelledById === me?.id ? 'Você cancelou o serviço' : `${other.first || 'A outra parte'} cancelou o serviço`}
          </AppText>
          <AppText>Motivo: {b.cancelReason}</AppText>
          {b.cancelledAt && <AppText variant="small">{formatWhen(b.cancelledAt)}</AppText>}
        </Sticker>
      )}

      {!isPro && b.status === 'SCHEDULED' && !cancelling && (
        <Button label="Cancelar serviço" icon={CircleX} variant="outline" compact onPress={() => setCancelling(true)} />
      )}
      {!isPro && b.status === 'SCHEDULED' && cancelling && (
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

      {canReview && !reviewed && (
        <>
          {b.otherReviewed && (
            <AppText variant="small" color={colors.muted}>
              {other.first} já avaliou. A nota aparece quando você avaliar também.
            </AppText>
          )}
          <Button label={isPro ? 'Avaliar o cliente' : 'Avaliar o serviço'} icon={Star} onPress={() => router.push(`/reviews/${b.id}`)} />
          <AppText variant="small" color={colors.muted}>
            Prazo para avaliar: até {formatWhen(b.reviewUntil!)}
          </AppText>
        </>
      )}
      {reviewed && !theirReview && reviewOpen && (
        <Badge label={`Avaliação enviada. A nota de ${other.first} aparece quando avaliar também.`} color={colors.category.mint} />
      )}
      {reviewed && (theirReview || !reviewOpen) && <Badge label="Avaliação enviada. Obrigado!" color={colors.category.mint} />}
      {theirReview && (
        <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="caption" color={colors.muted}>
            {isPro ? 'NOTA QUE O CLIENTE DEU' : 'NOTA QUE O PROFISSIONAL DEU'}
          </AppText>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} size={22} color={colors.ink} fill={n <= theirReview.stars ? colors.yellow : colors.white} strokeWidth={2} />
            ))}
          </View>
        </Sticker>
      )}
    </Screen>
  );
}
