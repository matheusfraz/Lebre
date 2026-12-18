import { XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Sticker, TextField } from '@/components';
import { colors, spacing } from '@/theme';
import { useCancelOrder } from '../api';

/**
 * "Cancelar pedido", then the reason: it stays in the chat with the professional the order was
 * sent to and with each one who quoted it, so they keep a record of what happened.
 */
export function CancelOrderBox({ orderId, variant }: { orderId: string; variant: 'danger' | 'outline' }) {
  const cancel = useCancelOrder();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  if (!open) return <Button label="Cancelar pedido" icon={XCircle} variant={variant} onPress={() => setOpen(true)} />;

  return (
    <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <AppText variant="h3">Cancelar o pedido?</AppText>
      <AppText variant="small">Os profissionais deixam de ver o pedido. O motivo fica registrado na conversa com eles.</AppText>
      <TextField
        label="Motivo do cancelamento"
        placeholder="Ex: resolvi de outro jeito"
        multiline
        value={reason}
        onChangeText={setReason}
        maxLength={300}
      />
      {cancel.error && <AppText color={colors.danger}>{cancel.error.message}</AppText>}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="Voltar" variant="outline" compact style={{ flex: 1 }} onPress={() => setOpen(false)} />
        <Button
          label="Cancelar pedido"
          variant="danger"
          compact
          style={{ flex: 1 }}
          disabled={reason.trim().length < 3}
          loading={cancel.isPending}
          onPress={() => cancel.mutate({ id: orderId, reason: reason.trim() }, { onSuccess: () => setOpen(false) })}
        />
      </View>
    </Sticker>
  );
}
