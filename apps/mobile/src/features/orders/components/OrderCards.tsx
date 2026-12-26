import { type BookingSummary, formatBRL, MAX_QUOTES_PER_ORDER, type OrderSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, CircleCheck, Clock, FileText, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import {
  AppText,
  Avatar,
  Button,
  CategoryCircle,
  FittedText,
  ListCard,
  ListRow,
  orderCard,
  OrderCardSize,
  SlotsBar,
  Sticker,
} from '@/components';
import { bookingStatusFor, finishedAt, isDeleted, orderStatusFor, personName, timeAgo, timeLeft } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { serviceOf } from '../service';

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

/** Still looking for a professional: each of these orders has its own card. The others are booked, in "Agendados", or over. */
export function isLooking(order: OrderSummary): boolean {
  return order.status === 'OPEN' || order.status === 'NEGOTIATING';
}

/** On top of a card: where the order stands, yellow when it waits for the client. With the time left for a direct order to be answered. */
function StatusLine({ order }: { order: OrderSummary }) {
  const quoted = hasQuotesToSee(order);
  const Icon: LucideIcon = quoted ? FileText : Clock;
  const color = quoted ? colors.ink : colors.white;
  return (
    <>
      <Icon size={17} color={color} strokeWidth={2.5} />
      <AppText variant="label" color={color} style={{ flex: 1 }}>
        {quoted && order.type === 'OPEN' ? 'Escolha um orçamento' : orderStatusFor(order).label}
      </AppText>
      <FittedText variant="small" color={color} style={{ fontWeight: '700' }}>
        {order.type === 'DIRECT' && order.status === 'OPEN' && order.expiresAt ? timeLeft(order.expiresAt) : timeAgo(order.createdAt)}
      </FittedText>
    </>
  );
}

/** An order that is looking for a professional: what was asked, and how many quotes came in. */
export function OpenOrderCard({ order }: { order: OrderSummary }) {
  const direct = order.type === 'DIRECT';
  const received = Math.min(order._count.quotes, MAX_QUOTES_PER_ORDER);
  const open = () => router.push(`/orders/${order.id}`);
  return (
    <OrderCardSize>
      <Sticker top={{ color: hasQuotesToSee(order) ? colors.yellow : colors.purple, content: <StatusLine order={order} /> }}>
        <Pressable
          onPress={open}
          accessibilityRole="button"
          style={({ pressed }) => ({
            padding: orderCard.padding,
            gap: orderCard.gap,
            backgroundColor: pressed ? colors.lavender : colors.white,
          })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <CategoryCircle slug={order.category.slug} size={orderCard.icon} />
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
          <View style={{ paddingHorizontal: orderCard.padding, paddingBottom: orderCard.padding }}>
            <Button label={received === 1 ? 'Ver orçamento' : 'Ver orçamentos'} variant="secondary" compact flat onPress={open} />
          </View>
        )}
      </Sticker>
    </OrderCardSize>
  );
}

/** One word for an order that ended well or was cancelled. The other endings need the whole status, such as who did not answer. */
const ENDED: Partial<Record<OrderSummary['status'], { label: string; color: string; icon?: LucideIcon }>> = {
  COMPLETED: { label: 'Concluído', color: colors.category.mint, icon: CircleCheck },
  CANCELLED: { label: 'Cancelado', color: colors.purpleSoft },
};

/** The orders that are over, in one card, the last to end on top. One that had a service shows its price and day, and opens it. */
export function PastOrders({ orders, bookings }: { orders: OrderSummary[]; bookings: BookingSummary[] }) {
  const past = orders
    .map((order) => {
      const service = serviceOf(order, bookings);
      return { order, service, end: (service && (finishedAt(service) ?? service.cancelledAt)) ?? order.createdAt };
    })
    .sort((a, b) => b.end.localeCompare(a.end));
  return (
    <OrderCardSize>
      <ListCard>
        {past.map(({ order, service }) => {
          const to = order.type === 'DIRECT' && order.targetProfessional ? `Para ${personName(order.targetProfessional.user)} · ` : '';
          const ended = ENDED[order.status];
          const tag = ended && service?.status === 'COMPLETED' ? { ...ended, label: bookingStatusFor(service, true).label } : ended;
          return (
            <ListRow
              key={order.id}
              left={<CategoryCircle slug={order.category.slug} />}
              title={order.category.name}
              value={service && formatBRL(service.quote.amountCents)}
              detail={`${to}${order.description}`}
              tag={tag}
              status={tag ? undefined : service ? bookingStatusFor(service, true) : orderStatusFor(order)}
              onPress={() => router.push(service ? `/bookings/${service.id}` : `/orders/${order.id}`)}
            />
          );
        })}
      </ListCard>
    </OrderCardSize>
  );
}
