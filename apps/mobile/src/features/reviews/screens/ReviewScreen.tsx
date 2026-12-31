import { useLocalSearchParams } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Button, ErrorState, Header, Loading, Screen, TextField } from '@/components';
import { useBooking, useSendReview } from '@/features/bookings/api';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';

const LABELS = ['', 'Ruim', 'Fraco', 'Ok', 'Bom', 'Excelente!'];

/** The client rates the work, with a comment if they want. The professional gives only stars, on the screen of the service. */
export function ReviewScreen() {
  /** `stars`: already chosen on the screen of the service. */
  const { bookingId, stars: chosen } = useLocalSearchParams<{ bookingId: string; stars?: string }>();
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

  // A failure shows above the button.
  const submit = () => send.mutate({ stars, comment: comment.trim() || undefined }, { onSuccess: goBack });

  return (
    <Screen footer={<Button label="Enviar avaliação" onPress={submit} disabled={!stars} loading={send.isPending} />}>
      <Header title="Avaliação" />
      <AppText variant="h1">Como foi o serviço?</AppText>
      <AppText color={colors.muted}>Sua nota ajuda outras pessoas a escolher e dá destaque a quem trabalha bem.</AppText>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.lg }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setStars(n)} accessibilityRole="button" accessibilityLabel={`${n} estrelas`} hitSlop={4}>
            <Star
              size={48}
              color={n <= stars ? colors.star : colors.control}
              fill={n <= stars ? colors.star : colors.white}
              strokeWidth={2}
            />
          </Pressable>
        ))}
      </View>
      <AppText variant="h2" center>
        {LABELS[stars]}
      </AppText>
      <TextField
        label="Quer contar mais? (opcional)"
        placeholder="Pontualidade, capricho, atendimento…"
        multiline
        value={comment}
        onChangeText={setComment}
        maxLength={600}
      />
      {b.status === 'SCHEDULED' && (
        <AppText variant="small" color={colors.muted}>
          Ao enviar, o serviço fica concluído.
        </AppText>
      )}
      {send.error && <AppText color={colors.danger}>{send.error.message}</AppText>}
    </Screen>
  );
}
