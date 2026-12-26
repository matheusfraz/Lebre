import { formatBRL, type MyQuote } from '@lebre/shared';
import { View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { formatStarts } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** What the professional offered in an order: price, days and hours, and the message. */
export function MyQuoteCard({ quote: q }: { quote: MyQuote }) {
  const when = q.status === 'ACCEPTED' ? 'Dia do serviço' : q.starts.length > 1 ? 'Seus horários' : 'Seu horário';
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
    </Sticker>
  );
}
