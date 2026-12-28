import { MAX_QUOTES_PER_ORDER, type OrderDetail } from '@lebre/shared';
import { router } from 'expo-router';
import { Send } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Button, KeptBadge, SectionHeader, SlotsBar, StepsPage, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useAvailableOrders, useMyQuotes } from '@/features/quotes/api';
import { ClientHeader } from '@/features/quotes/components/ClientHeader';
import { MyQuoteCard } from '@/features/quotes/components/MyQuoteCard';
import { RenewSubscriptionCard } from '@/features/subscription/components/RenewSubscriptionCard';
import { formatWhen, orderStatusForPro, timeAgo } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { DeclineOrderBox } from './DeclineOrderBox';
import { OrderInfo } from './OrderInfo';
import { PhotoGallery } from './PhotoGallery';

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
      <Sticker color={status.color} contentStyle={{ padding: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {status.icon && <status.icon size={22} color={colors.ink} strokeWidth={2.5} />}
          <AppText variant="h3" style={{ flex: 1 }}>
            {status.label}
          </AppText>
          <AppText variant="small">{timeAgo(o.createdAt)}</AppText>
        </View>
      </Sticker>

      {myQuote && <MyQuoteCard quote={myQuote} />}

      {o.client && (
        <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <ClientHeader client={o.client} rating={o.clientRating} />
          <KeptBadge percent={o.clientKeptPercent} />
          {taken !== undefined && (
            <View style={{ gap: 6 }}>
              <SlotsBar filled={Math.min(taken, MAX_QUOTES_PER_ORDER)} total={MAX_QUOTES_PER_ORDER} />
              <AppText variant="small" style={{ fontWeight: '700' }}>
                {Math.min(taken, MAX_QUOTES_PER_ORDER)} de {MAX_QUOTES_PER_ORDER} vagas preenchidas
              </AppText>
            </View>
          )}
        </Sticker>
      )}

      <SectionHeader title="Detalhes do pedido" />
      <OrderInfo order={o} viewer="professional" />

      <SectionHeader title={o.photoUrls.length ? `Fotos (${o.photoUrls.length})` : 'Fotos'} />
      {o.photoUrls.length > 0 && <PhotoGallery photos={o.photoUrls} />}
      <AppText variant="small" color={colors.muted}>
        {o.photoUrls.length > 0 ? 'Toque numa foto para ampliar.' : 'O cliente não enviou fotos.'}
      </AppText>

      {/* Without a subscription only a direct order that came before can still be answered. */}
      {!o.myQuote &&
        !o.declinedAt &&
        openish &&
        (me?.professional?.verifiedAt && !me.professional.working && !direct ? (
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
