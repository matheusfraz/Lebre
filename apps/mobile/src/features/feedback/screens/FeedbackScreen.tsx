import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText, Button, EmptyState, Header, Loading, Screen, TextField } from '@/components';
import { Stars } from '@/features/bookings/components/Stars';
import { formatWhen } from '@/lib/format';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';
import { useMyFeedback, useSendFeedback } from '../api';

const LABELS = ['Toque nas estrelas', 'Ruim', 'Fraco', 'Ok', 'Bom', 'Excelente!'];

/** Perfil > Ajuda > Dar feedback: stars and an optional comment about the app. Only the Lebre team reads it. One every 24 hours. */
export function FeedbackScreen() {
  const mine = useMyFeedback();
  const send = useSendFeedback();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');

  // A failure shows above the button.
  const submit = () =>
    send.mutate(
      { stars, comment: comment.trim() || undefined },
      {
        onSuccess: () => {
          goBack();
          Alert.alert('Obrigado!', 'Seu feedback chegou para a equipe do Lebre.');
        },
      },
    );

  // Not while sending: the notice would replace the form as the screen closes. If reading it fails, the form still shows.
  const nextAt = send.isPending || send.isSuccess ? null : mine.data?.nextAt;
  if (mine.isLoading || nextAt)
    return (
      <Screen>
        <Header title="Feedback" />
        {nextAt ? (
          <EmptyState
            title="Já recebemos seu feedback"
            message={`Obrigado! Você pode enviar outro a partir de ${formatWhen(nextAt)}. Se precisar de ajuda antes, use “Falar com o suporte”, no Perfil.`}
          />
        ) : (
          <Loading />
        )}
      </Screen>
    );

  return (
    <Screen footer={<Button label="Enviar feedback" onPress={submit} disabled={!stars} loading={send.isPending} />}>
      <Header title="Feedback" />
      <AppText variant="h1">O que você acha do Lebre?</AppText>
      <AppText color={colors.muted}>Só a equipe do Lebre vê. Sua opinião ajuda a melhorar o aplicativo.</AppText>
      <View style={{ gap: spacing.md, paddingVertical: spacing.lg }}>
        <Stars size={48} value={stars} onPress={setStars} />
        <AppText variant="h2" center color={stars ? colors.ink : colors.muted}>
          {LABELS[stars]}
        </AppText>
      </View>
      <TextField
        label="Quer contar mais? (opcional)"
        placeholder="O que você gostou, o que faltou, o que deu errado…"
        multiline
        value={comment}
        onChangeText={setComment}
        maxLength={1000}
      />
      <AppText variant="small" color={colors.muted}>
        Precisa de uma resposta? Use “Falar com o suporte”, no Perfil.
      </AppText>
      {send.error && <AppText color={colors.danger}>{send.error.message}</AppText>}
    </Screen>
  );
}
