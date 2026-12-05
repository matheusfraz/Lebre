import { MAX_QUOTES_PER_ORDER } from '@lebre/shared';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Bell, MapPin, RefreshCw, Send, Users, XCircle } from 'lucide-react-native';
import { Alert, Platform, ScrollView, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Header, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useAcceptQuote, useQuotes, useRejectQuote } from '@/features/quotes/api';
import { QuoteCard } from '@/features/quotes/components/QuoteCard';
import { orderStatus, timeAgo, timeLeft, urgencyLabel } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';
import { useCancelOrder, useDemandAlert, useOrder, useRenewOrder } from '../api';

function confirm(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Voltar', style: 'cancel' },
    { text: 'Confirmar', style: 'destructive', onPress: onConfirm },
  ]);
}

export function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const order = useOrder(id);
  const isOwner = !!order.data && order.data.clientId === me?.id;
  const quotes = useQuotes(id, isOwner);
  const accept = useAcceptQuote(id);
  const reject = useRejectQuote(id);
  const cancel = useCancelOrder();
  const renew = useRenewOrder();
  const alert = useDemandAlert();

  if (order.isLoading) return <Screen><Header /><Loading /></Screen>;
  if (order.error || !order.data) return <Screen><Header /><ErrorState error={order.error} onRetry={() => order.refetch()} /></Screen>;

  const o = order.data;
  const status = orderStatus[o.status];
  const openish = o.status === 'OPEN' || o.status === 'NEGOTIATING';
  const quoteList = quotes.data ?? [];
  const noQuotes = isOwner && openish && !quotes.isLoading && quoteList.length === 0;
  const stale = noQuotes && Date.now() - new Date(o.createdAt).getTime() > 2 * 3_600_000;
  const directFailed = o.type === 'DIRECT' && (o.status === 'EXPIRED' || (noQuotes && !!o.expiresAt && new Date(o.expiresAt) < new Date()));

  async function onAccept(quoteId: string) {
    const booking = await accept.mutateAsync(quoteId).catch((e: Error) => {
      Alert.alert('Não deu certo', e.message);
      return null;
    });
    if (booking) router.replace(`/bookings/${booking.id}`);
  }

  return (
    <Screen onRefresh={() => Promise.all([order.refetch(), quotes.refetch()])} refreshing={order.isRefetching}>
      <Header title={o.category.name} />

      <Sticker color={status.color} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="h3">{status.label}</AppText>
          <AppText variant="small">{timeAgo(o.createdAt)}</AppText>
        </View>
        {isOwner && openish && o.type === 'OPEN' && (
          <AppText variant="small">
            {quoteList.length} de {MAX_QUOTES_PER_ORDER} orçamentos recebidos{o.expiresAt ? ` · ${timeLeft(o.expiresAt)}` : ''}
          </AppText>
        )}
        {isOwner && openish && o.type === 'DIRECT' && o.expiresAt && (
          <AppText variant="small">Aguardando resposta do profissional · {timeLeft(o.expiresAt)}</AppText>
        )}
      </Sticker>

      <AppText>{o.description}</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        <Badge label={urgencyLabel[o.urgency]} color={colors.white} />
        <Badge label={o.type === 'DIRECT' ? 'Pedido direto' : 'Pedido aberto'} color={colors.purpleSoft} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MapPin size={16} color={colors.muted} strokeWidth={2.5} />
        <AppText color={colors.muted}>{o.address.text ? `${o.address.text} · ${o.address.neighborhood}` : `${o.address.neighborhood}, ${o.address.city}`}</AppText>
      </View>

      {o.photoUrls.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
          {o.photoUrls.map((uri) => (
            <Image key={uri} source={{ uri }} style={{ width: 120, height: 120, borderRadius: radius.md, borderWidth: 2.5, borderColor: colors.ink }} />
          ))}
        </ScrollView>
      )}

      {!isOwner && (
        <>
          {o.myQuote ? (
            <Badge label={o.myQuote.status === 'ACCEPTED' ? 'Seu orçamento foi aceito' : 'Orçamento enviado'} color={colors.category.mint} />
          ) : (
            openish && <Button label="Enviar orçamento" icon={Send} variant="secondary" onPress={() => router.push(`/pro/quote/${o.id}`)} />
          )}
        </>
      )}

      {isOwner && quoteList.length > 0 && (
        <>
          <SectionHeader title="Orçamentos" />
          {quoteList.map((q) => (
            <QuoteCard
              key={q.id}
              quote={q}
              accepting={accept.isPending && accept.variables === q.id}
              actionsDisabled={accept.isPending || !openish}
              onAccept={openish ? () => onAccept(q.id) : undefined}
              onReject={openish ? () => reject.mutate(q.id) : undefined}
            />
          ))}
          <AppText variant="small" color={colors.muted}>
            O pagamento é combinado direto com o profissional. O Lebre não cobra nada de você.
          </AppText>
        </>
      )}

      {isOwner && noQuotes && !stale && !directFailed && (
        <Sticker color={colors.white} contentStyle={{ padding: spacing.lg, gap: 4 }}>
          <AppText variant="h3">Avisamos os profissionais da região</AppText>
          <AppText variant="small" color={colors.muted}>
            Os orçamentos chegam por notificação. Normalmente leva alguns minutos.
          </AppText>
        </Sticker>
      )}

      {isOwner && directFailed && (
        <>
          <SectionHeader title="O profissional não respondeu" />
          <AppText color={colors.muted}>Escolha o que fazer com o pedido:</AppText>
          <Button label="Mandar para outro profissional" icon={Users} variant="outline" onPress={() => router.push({ pathname: '/professionals', params: { categoryId: o.category.id, name: o.category.name } })} />
          <Button label="Pedir para até 5 profissionais" icon={Send} variant="secondary" onPress={() => router.push({ pathname: '/orders/new', params: { categoryId: o.category.id } })} />
        </>
      )}

      {isOwner && (stale || o.status === 'EXPIRED') && !directFailed && (
        <>
          <SectionHeader title={o.status === 'EXPIRED' ? 'Pedido expirado' : 'Ainda sem orçamentos'} />
          <AppText color={colors.muted}>Algumas ideias para receber respostas:</AppText>
          {o.status === 'EXPIRED' && !o.renewed && <Button label="Renovar por mais 3 dias" icon={RefreshCw} variant="secondary" loading={renew.isPending} onPress={() => renew.mutate(o.id)} />}
          <Button label="Melhorar a descrição ou trocar a categoria" variant="outline" onPress={() => router.push({ pathname: '/orders/new', params: { categoryId: o.category.id } })} />
          <Button label={alert.isSuccess ? 'Vamos te avisar' : 'Me avise quando houver profissional'} icon={Bell} variant="outline" disabled={alert.isSuccess} loading={alert.isPending} onPress={() => alert.mutate(o.id)} />
        </>
      )}

      {isOwner && openish && (
        <Button
          label="Cancelar pedido"
          icon={XCircle}
          variant="danger"
          loading={cancel.isPending}
          onPress={() => confirm('Cancelar pedido?', 'Os profissionais deixam de ver este pedido.', () => cancel.mutate(o.id))}
        />
      )}
    </Screen>
  );
}
