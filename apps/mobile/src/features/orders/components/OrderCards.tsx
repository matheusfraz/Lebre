import { MAX_QUOTES_PER_ORDER, type OrderSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, CircleCheck, Clock, FileText, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Button, CategoryCircle, FittedText, ListCard, ListRow, SlotsBar, Sticker } from '@/components';
import { isDeleted, orderStatusFor, personName, timeAgo, timeLeft } from '@/lib/format';
import { border, colors, spacing } from '@/theme';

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

/** Still looking for a professional: each of these orders has its own card. The others are over, or already booked. */
export function isLooking(order: OrderSummary): boolean {
  return order.status === 'OPEN' || order.status === 'NEGOTIATING';
}

/** On top of a card: where the order stands, yellow when it waits for the client. With the time left for a direct order to be answered. */
function StatusLine({ order }: { order: OrderSummary }) {
  const quoted = hasQuotesToSee(order);
  const Icon: LucideIcon = quoted ? FileText : Clock;
  const color = quoted ? colors.ink : colors.white;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.lg,
        backgroundColor: quoted ? colors.yellow : colors.purple,
        borderBottomWidth: border.width,
        borderColor: border.color,
      }}
    >
      <Icon size={17} color={color} strokeWidth={2.5} />
      <AppText variant="label" color={color} style={{ flex: 1 }}>
        {quoted && order.type === 'OPEN' ? 'Escolha um orçamento' : orderStatusFor(order).label}
      </AppText>
      <FittedText variant="small" color={color} style={{ fontWeight: '700' }}>
        {order.type === 'DIRECT' && order.status === 'OPEN' && order.expiresAt ? timeLeft(order.expiresAt) : timeAgo(order.createdAt)}
      </FittedText>
    </View>
  );
}

/** An order that is looking for a professional: what was asked, and how many quotes came in. */
export function OpenOrderCard({ order }: { order: OrderSummary }) {
  const direct = order.type === 'DIRECT';
  const received = Math.min(order._count.quotes, MAX_QUOTES_PER_ORDER);
  const open = () => router.push(`/orders/${order.id}`);
  return (
    <Sticker>
      <StatusLine order={order} />
      <Pressable
        onPress={open}
        accessibilityRole="button"
        style={({ pressed }) => ({ padding: spacing.lg, gap: spacing.md, backgroundColor: pressed ? colors.lavender : colors.white })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CategoryCircle slug={order.category.slug} size={54} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="h2" numberOfLines={1}>
              {order.category.name}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={2}>
              {order.description}
            </AppText>
          </View>
          <ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />
        </View>
        {direct ? (
          <SentTo order={order} />
        ) : (
          <View style={{ gap: 7 }}>
            <SlotsBar filled={received} total={MAX_QUOTES_PER_ORDER} />
            <AppText variant="small" style={{ fontWeight: '700' }}>
              {received} de {MAX_QUOTES_PER_ORDER} orçamentos recebidos
            </AppText>
          </View>
        )}
      </Pressable>
      {received > 0 && (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}>
          <Button label={received === 1 ? 'Ver orçamento' : 'Ver orçamentos'} variant="secondary" compact flat onPress={open} />
        </View>
      )}
    </Sticker>
  );
}

/** One word for an order that ended well or was cancelled. The other endings need the whole status, such as who did not answer. */
const ENDED: Partial<Record<OrderSummary['status'], { label: string; color: string; icon?: LucideIcon }>> = {
  COMPLETED: { label: 'Concluído', color: colors.category.mint, icon: CircleCheck },
  CANCELLED: { label: 'Cancelado', color: colors.purpleSoft },
};

/** Orders that no longer look for a professional, together in one card: booked, or ended. */
export function OrderList({ orders }: { orders: OrderSummary[] }) {
  return (
    <ListCard>
      {orders.map((order) => {
        const to = order.type === 'DIRECT' && order.targetProfessional ? `Para ${personName(order.targetProfessional.user)} · ` : '';
        const tag = ENDED[order.status];
        return (
          <ListRow
            key={order.id}
            left={<CategoryCircle slug={order.category.slug} />}
            title={order.category.name}
            detail={`${to}${order.description}`}
            tag={tag}
            status={tag ? undefined : orderStatusFor(order)}
            onPress={() => router.push(`/orders/${order.id}`)}
          />
        );
      })}
    </ListCard>
  );
}
