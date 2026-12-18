import { Ban } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Sticker, TextField } from '@/components';
import { colors, spacing } from '@/theme';
import { useDeclineOrder } from '../api';

/**
 * "Recusar pedido" for the professional a direct order was sent to. The reason stays in the chat
 * with the client, who can then open the order to everyone or cancel it right away. Refusing does
 * not affect the stars and counts as a quick answer.
 */
export function DeclineOrderBox({ orderId }: { orderId: string }) {
  const decline = useDeclineOrder();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  if (!open) return <Button label="Recusar pedido" icon={Ban} variant="outline" onPress={() => setOpen(true)} />;

  return (
    <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <AppText variant="h3">Recusar o pedido?</AppText>
      <AppText variant="small">
        O motivo fica na conversa com o cliente, que já pode mandar o pedido para outros profissionais. Recusar não mexe nas suas estrelas e
        conta como resposta rápida.
      </AppText>
      <TextField
        label="Motivo"
        placeholder="Ex: estou com a agenda cheia esta semana"
        multiline
        value={reason}
        onChangeText={setReason}
        maxLength={300}
      />
      {decline.error && <AppText color={colors.danger}>{decline.error.message}</AppText>}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="Voltar" variant="outline" compact style={{ flex: 1 }} onPress={() => setOpen(false)} />
        <Button
          label="Recusar"
          icon={Ban}
          compact
          style={{ flex: 1 }}
          disabled={reason.trim().length < 3}
          loading={decline.isPending}
          onPress={() => decline.mutate({ id: orderId, reason: reason.trim() }, { onSuccess: () => setOpen(false) })}
        />
      </View>
    </Sticker>
  );
}
