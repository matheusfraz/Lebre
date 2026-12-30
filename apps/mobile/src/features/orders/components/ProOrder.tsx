import { MAX_QUOTES_PER_ORDER, type OrderDetail } from '@lebre/shared';
import { router } from 'expo-router';
import { Send } from 'lucide-react-native';
import { AppText, Button, StepsPage, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useAvailableOrders, useMyQuotes } from '@/features/quotes/api';
import { MyQuoteCard } from '@/features/quotes/components/MyQuoteCard';
import { RenewSubscriptionCard } from '@/features/subscription/components/RenewSubscriptionCard';
import { formatWhen, orderStatusForPro } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { DeclineOrderBox } from './DeclineOrderBox';
import { OrderAsk } from './OrderAsk';

interface ProOrderProps {
  order: OrderDetail;
  refetch: () => Promise<unknown>;
  refreshing: boolean;
}

/** An order as a professional sees it: who asked, what for, where their own quote stands and the way to send it. */
export function ProOrder({ order: o, refetch, refreshing }: ProOrderProps) {
  const { me } = useSession();
  const status = orderStatusForPro(o);
  const direct = o.type === 'DIRECT';
  const openish = o.status === 'OPEN' || o.status === 'NEGOTIATING';
  const myQuotes = useMyQuotes(!!o.myQuote);
  const myQuote = myQuotes.data?.find((q) => q.id === o.myQuote?.id);
  // How many quotes an open order has comes with the list of new orders. A direct one has no slots, though it is in that list too.
  const available = useAvailableOrders(openish && !direct && !o.myQuote);
  const taken = direct ? undefined : available.data?.find((a) => a.id === o.id)?.quote_count;
  const full = taken !== undefined && taken >= MAX_QUOTES_PER_ORDER;

  return (
    <StepsPage title={o.category.name} onRefresh={refetch} refreshing={refreshing}>
      {myQuote && <MyQuoteCard quote={myQuote} />}

      <OrderAsk order={o} status={status} taken={taken} />

      {/* Without a subscription no quote is sent, not even for a direct order that came before: it can only be refused. */}
      {!o.myQuote &&
        !o.declinedAt &&
        openish &&
        (me?.professional?.verifiedAt && !(direct ? me.professional.subscriptionActive : me.professional.working) ? (
          <RenewSubscriptionCard professional={me.professional} />
        ) : (
          <Button
            label={full ? 'Vagas esgotadas' : 'Enviar orçamento'}
            icon={full ? undefined : Send}
            variant="secondary"
            disabled={full}
            onPress={() => router.push(`/pro/quote/${o.id}`)}
          />
        ))}
      {/* A direct order can also be refused, with a reason, so the client does not wait for the deadline. */}
      {direct && o.status === 'OPEN' && !o.myQuote && o.targetProfessional?.userId === me?.id && <DeclineOrderBox orderId={o.id} />}

      {o.declinedAt && o.declineReason && (
        <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">Você recusou este pedido</AppText>
          <AppText>Motivo: {o.declineReason}</AppText>
          <AppText variant="small">{formatWhen(o.declinedAt)}</AppText>
        </Sticker>
      )}
      {o.status === 'CANCELLED' && o.cancelReason && (
        <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">O cliente cancelou este pedido</AppText>
          <AppText>Motivo: {o.cancelReason}</AppText>
        </Sticker>
      )}
    </StepsPage>
  );
}
