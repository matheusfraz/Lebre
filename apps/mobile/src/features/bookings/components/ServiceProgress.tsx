import type { BookingDetail } from '@lebre/shared';
import { router } from 'expo-router';
import { CheckCircle2, Clock, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Alert } from 'react-native';
import { AppText, Badge, Button } from '@/components';
import { formatDay } from '@/lib/format';
import { colors } from '@/theme';
import { useBookingAction, useSendReview } from '../api';
import { Note } from './Note';
import { Stars } from './Stars';

interface ServiceProgressProps {
  booking: BookingDetail;
  isPro: boolean;
  /** First name of the other side, empty when there is none. */
  other: string;
  /** Read the service again: it may have changed meanwhile. */
  onStale: () => void;
}

const useActions = (id: string, onStale: () => void) => {
  const action = useBookingAction(id);
  const onError = (e: Error) => {
    Alert.alert('Não deu certo', e.message);
    onStale();
  };
  return { action, onError };
};

/** Under way: the same "Concluir serviço" for both. The client's ends it at once; the professional's asks the client. */
export function UnderWay({ booking: b, isPro, other, onStale }: ServiceProgressProps) {
  const { action, onError } = useActions(b.id, onStale);
  const finish = () =>
    isPro ? action.mutate('done', { onError }) : action.mutate('confirm', { onError, onSuccess: () => router.push(`/reviews/${b.id}`) });
  return (
    <>
      {b.notDoneAt &&
        (isPro ? (
          <Note
            icon={TriangleAlert}
            title={`${other || 'O cliente'} disse que ainda não terminou`}
            text="Combine pelo chat o que falta e conclua de novo quando terminar. Sua vaga continua livre."
          />
        ) : (
          <Note icon={Clock} title={`Avisamos ${other || 'o profissional'}`} text="Combine pelo chat o que falta." />
        ))}
      <Button flat label="Concluir serviço" icon={CheckCircle2} loading={action.isPending} onPress={finish} />
      <AppText variant="small" color={colors.muted}>
        Toque só quando o serviço terminar.
      </AppText>
    </>
  );
}

/** The professional finished: the client's review completes the service, or they say it is not finished. */
export function ClientAnswer({ booking: b, onStale }: Pick<ServiceProgressProps, 'booking' | 'onStale'>) {
  const { action, onError } = useActions(b.id, onStale);
  return (
    <>
      <AppText variant="h3">Como foi o serviço?</AppText>
      <Stars size={40} onPress={(stars) => openReview(b.id, stars)} />
      <AppText variant="small" color={colors.muted}>
        Sua nota conclui o serviço. Se não responder até {formatDay(b.answerUntil!)}, ele conclui sozinho.
      </AppText>
      <Button
        flat
        compact
        label="Ainda não terminou"
        variant="outline"
        disabled={action.isPending}
        loading={action.isPending && action.variables === 'not-done'}
        onPress={() => action.mutate('not-done', { onError })}
      />
      <Button
        flat
        compact
        label="Concluir sem avaliar"
        variant="ghost"
        disabled={action.isPending}
        loading={action.isPending && action.variables === 'confirm'}
        onPress={() => action.mutate('confirm', { onError })}
      />
    </>
  );
}

const openReview = (bookingId: string, stars?: number) =>
  router.push({ pathname: '/reviews/[bookingId]', params: { bookingId, ...(stars && { stars: String(stars) }) } });

type Review = BookingDetail['reviews'][number];

/** A review already given: the stars and what was written with them. */
export function GivenReview({ review }: { review: Review }) {
  return (
    <>
      <Stars size={24} value={review.stars} />
      {review.comment && <AppText>“{review.comment}”</AppText>}
    </>
  );
}

interface ReviewPartProps {
  booking: BookingDetail;
  isPro: boolean;
  other: string;
  /** The one I already gave. */
  mine?: Review;
}

/** My review of the other side: the professional's stars go from here; the client's open the screen where they can also write. */
export function MyReview({ booking: b, isPro, other, mine }: ReviewPartProps) {
  const send = useSendReview(b.id);
  const [stars, setStars] = useState(0);
  const waiting = b.status === 'SCHEDULED';
  // Kept until then, so nobody answers a bad grade with another.
  const kept = waiting && (
    <AppText variant="small" color={colors.muted}>
      Sua nota aparece quando {other || 'o cliente'} confirmar, ou em {formatDay(b.answerUntil!)}.
    </AppText>
  );

  if (mine)
    return (
      <>
        <Badge label="Avaliação enviada" color={colors.category.mint} />
        <GivenReview review={mine} />
        {kept}
      </>
    );
  if (!isPro)
    return (
      <>
        <AppText variant="h3">Como foi o serviço?</AppText>
        <Stars size={40} onPress={(n) => openReview(b.id, n)} />
        <AppText variant="small" color={colors.muted}>
          Você pode avaliar até {formatDay(b.reviewUntil!)}.
        </AppText>
      </>
    );
  return (
    <>
      <AppText variant="h3">Como foi com {other || 'o cliente'}?</AppText>
      <Stars size={40} value={stars} onPress={setStars} />
      <Button
        flat
        compact
        label="Enviar avaliação"
        variant="secondary"
        disabled={!stars}
        loading={send.isPending}
        onPress={() => send.mutate({ stars })}
      />
      {send.error && (
        <AppText variant="small" color={colors.danger}>
          {send.error.message}
        </AppText>
      )}
      {kept || (
        <AppText variant="small" color={colors.muted}>
          Você pode avaliar até {formatDay(b.reviewUntil!)}.
        </AppText>
      )}
    </>
  );
}
