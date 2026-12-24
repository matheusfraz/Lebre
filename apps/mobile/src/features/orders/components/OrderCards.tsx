import { MAX_QUOTES_PER_ORDER, type OrderSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Button, CategoryIcon, ListCard, ListRow, SlotsBar, Sticker } from '@/components';
import { isDeleted, orderStatusFor, personName, timeAgo, timeLeft } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** Quotes came in and the client has not chosen yet: these orders come first, each in its own card. */
export function hasQuotesToSee(order: OrderSummary): boolean {
  return (order.status === 'OPEN' || order.status === 'NEGOTIATING') && order._count.quotes > 0;
}

/** Who a direct order went to: "Enviado para Carlos Lima", with the photo. */
function SentTo({ order }: { order: OrderSummary }) {
  const user = order.targetProfessional?.user;
  if (!user) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Avatar name={user.name} photoUrl={user.photoUrl} size={32} round deleted={isDeleted(user)} />
      <AppText variant="small" style={{ flex: 1 }}>
        Enviado para{' '}
        <AppText variant="small" style={{ fontWeight: '800' }}>
          {personName(user)}
        </AppText>
      </AppText>
    </View>
  );
}

/** An order with quotes waiting for the client's choice. */
export function QuotedOrderCard({ order }: { order: OrderSummary }) {
  const direct = order.type === 'DIRECT';
  const received = Math.min(order._count.quotes, MAX_QUOTES_PER_ORDER);
  const open = () => router.push(`/orders/${order.id}`);
  return (
    <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, opacity: pressed ? 0.6 : 1 })}
      >
        <CategoryIcon slug={order.category.slug} />
        <View style={{ flex: 1 }}>
          <AppText variant="h3" numberOfLines={1}>
            {order.category.name}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {direct ? 'Pedido direto' : 'Para todos da região'} · {timeAgo(order.createdAt)}
          </AppText>
        </View>
        <ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />
      </Pressable>
      {direct && <SentTo order={order} />}
      <AppText numberOfLines={2}>{order.description}</AppText>
      {direct ? (
        <AppText variant="small" style={{ fontWeight: '700' }}>
          {orderStatusFor(order).label}
        </AppText>
      ) : (
        <View style={{ gap: 6 }}>
          <SlotsBar filled={received} total={MAX_QUOTES_PER_ORDER} />
          <AppText variant="small" style={{ fontWeight: '700' }}>
            {received} de {MAX_QUOTES_PER_ORDER} orçamentos recebidos
          </AppText>
        </View>
      )}
      <Button label={received === 1 ? 'Ver orçamento' : 'Ver orçamentos'} variant="secondary" compact flat onPress={open} />
    </Sticker>
  );
}

/** The other orders in one card: waiting for quotes, booked, finished, cancelled. */
export function OrderList({ orders }: { orders: OrderSummary[] }) {
  return (
    <ListCard>
      {orders.map((order) => {
        const direct = order.type === 'DIRECT';
        const to = direct && order.targetProfessional ? `Para ${personName(order.targetProfessional.user)} · ` : '';
        return (
          <ListRow
            key={order.id}
            left={<CategoryIcon slug={order.category.slug} />}
            title={order.category.name}
            detail={`${to}${order.description}`}
            status={orderStatusFor(order)}
            note={direct && order.status === 'OPEN' && order.expiresAt ? timeLeft(order.expiresAt) : undefined}
            onPress={() => router.push(`/orders/${order.id}`)}
          />
        );
      })}
    </ListCard>
  );
}
