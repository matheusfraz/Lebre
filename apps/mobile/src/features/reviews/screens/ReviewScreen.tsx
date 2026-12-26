import { useLocalSearchParams } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { REVIEW_WINDOW_DAYS } from '@lebre/shared';
import { AppText, Button, ErrorState, Header, Loading, Screen, Sticker, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { useBooking, useSendReview } from '@/features/bookings/api';
import { firstName } from '@/lib/format';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';

const LABELS = ['', 'Ruim', 'Fraco', 'Ok', 'Bom', 'Excelente!'];

export function ReviewScreen() {
  /** `stars`: already chosen on the screen of the service. */
  const { bookingId, stars: chosen } = useLocalSearchParams<{ bookingId: string; stars?: string }>();
  const { me } = useSession();
  const booking = useBooking(bookingId);
  const send = useSendReview(bookingId);
  const [stars, setStars] = useState(Number(chosen) || 0);
  const [comment, setComment] = useState('');

  if (booking.isLoading)
    return (
      <Screen>
        <Header title="Avaliação" />
        <Loading />
      </Screen>
    );
  if (booking.error || !booking.data)
    return (
      <Screen>
        <Header title="Avaliação" />
        <ErrorState error={booking.error} onRetry={() => booking.refetch()} />
      </Screen>
    );

  const b = booking.data;
  // Professionals rate clients with stars only; clients rate the work and may add a comment.
  const ratingClient = b.professionalId === me?.id;
  const otherName = firstName(ratingClient ? b.client.name : b.professional.user.name);

  async function submit() {
    await send.mutateAsync({ stars, comment: ratingClient ? undefined : comment.trim() || undefined });
    goBack();
  }

  return (
    <Screen footer={<Button label="Enviar avaliação" onPress={submit} disabled={!stars} loading={send.isPending} />}>
      <Header title="Avaliação" />
      <AppText variant="h1">{ratingClient ? `Como foi atender ${otherName}?` : 'Como foi o serviço?'}</AppText>
      <AppText color={colors.muted}>
        {ratingClient
          ? 'Só estrelas, sem comentário. A média ajuda outros profissionais a decidir antes de mandar um orçamento.'
          : 'Sua nota ajuda outras pessoas a escolher e dá destaque a quem trabalha bem.'}
      </AppText>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.lg }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setStars(n)} accessibilityRole="button" accessibilityLabel={`${n} estrelas`} hitSlop={4}>
            <Star size={48} color={colors.ink} fill={n <= stars ? colors.yellow : colors.white} strokeWidth={2} />
          </Pressable>
        ))}
      </View>
      <AppText variant="h2" center>
        {LABELS[stars]}
      </AppText>
      {!ratingClient && (
        <TextField
          label="Quer contar mais? (opcional)"
          placeholder="Pontualidade, capricho, atendimento…"
          multiline
          value={comment}
          onChangeText={setComment}
          maxLength={600}
        />
      )}
      <Sticker color={colors.purpleSoft} contentStyle={{ padding: spacing.lg, gap: 4 }}>
        <AppText variant="h3">{b.otherReviewed ? `${otherName} já avaliou você` : 'Avaliação às cegas'}</AppText>
        <AppText variant="small">
          {b.otherReviewed
            ? 'As duas notas aparecem assim que você enviar a sua.'
            : `Nenhum dos dois vê a nota do outro até ambos avaliarem, ou até acabar o prazo de ${REVIEW_WINDOW_DAYS} dias. Assim ninguém dá nota para revidar.`}
        </AppText>
      </Sticker>
      {send.error && <AppText color={colors.danger}>{send.error.message}</AppText>}
    </Screen>
  );
}
