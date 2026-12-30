import { formatBRL, type MyQuote } from '@lebre/shared';
import { Undo2 } from 'lucide-react-native';
import { Alert, View } from 'react-native';
import { AppText, Button, Sticker } from '@/components';
import { formatStarts } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useWithdrawQuote } from '../api';

/** What the professional offered in an order: price, days and hours, and the message. While the client has not answered, it can be taken back. */
export function MyQuoteCard({ quote: q }: { quote: MyQuote }) {
  const when = q.status === 'ACCEPTED' ? 'Dia do serviço' : q.starts.length > 1 ? 'Seus horários' : 'Seu horário';
  const withdraw = useWithdrawQuote(q.orderId);
  const waiting = q.status === 'SENT' || q.status === 'PAUSED';
  const confirm = () =>
    Alert.alert(
      `Retirar o orçamento de ${formatBRL(q.amountCents)}?`,
      'O cliente fica sabendo que você retirou, e não dá para mandar outro orçamento para este pedido.',
      [
        { text: 'Voltar', style: 'cancel' },
        { text: 'Retirar orçamento', style: 'destructive', onPress: () => withdraw.mutate(q.id) },
      ],
    );
  return (
    <Sticker shadow={false} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <AppText variant="h3" style={{ flex: 1 }}>
          Seu orçamento
        </AppText>
        <AppText variant="h2">{formatBRL(q.amountCents)}</AppText>
      </View>
      {q.starts.length > 0 && (
        <AppText>
          <AppText style={{ fontWeight: '700' }}>{when}:</AppText> {formatStarts(q.starts)}
        </AppText>
      )}
      {!!q.message && <AppText color={colors.muted}>“{q.message}”</AppText>}
      {waiting && (
        <Button label="Retirar orçamento" icon={Undo2} variant="outline" compact onPress={confirm} loading={withdraw.isPending} />
      )}
      {withdraw.error && <AppText color={colors.danger}>{withdraw.error.message}</AppText>}
    </Sticker>
  );
}
