import { useLocalSearchParams } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Button, Header, Screen, TextField } from '@/components';
import { useSendReview } from '@/features/bookings/api';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';

const LABELS = ['', 'Ruim', 'Fraco', 'Ok', 'Bom', 'Excelente!'];

export function ReviewScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const send = useSendReview(bookingId);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');

  async function submit() {
    await send.mutateAsync({ stars, comment: comment.trim() || undefined });
    goBack();
  }

  return (
    <Screen footer={<Button label="Enviar avaliação" onPress={submit} disabled={!stars} loading={send.isPending} />}>
      <Header title="Avaliação" />
      <AppText variant="h1">Como foi o serviço?</AppText>
      <AppText color={colors.muted}>Sua nota ajuda outras pessoas a escolher e dá destaque a quem trabalha bem.</AppText>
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
      <TextField label="Quer contar mais? (opcional)" placeholder="Pontualidade, capricho, atendimento…" multiline value={comment} onChangeText={setComment} maxLength={600} />
      {send.error && <AppText color={colors.danger}>{(send.error as Error).message}</AppText>}
    </Screen>
  );
}
