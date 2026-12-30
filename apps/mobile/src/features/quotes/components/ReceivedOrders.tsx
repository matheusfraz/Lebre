import { MAX_QUOTES_PER_ORDER, type AvailableOrder } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, CreditCard, Hourglass, Send } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Button, FittedText, ListCard, ListRow, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { isDeleted, personFirstName, timeLeft, wantedBy } from '@/lib/format';
import { colors, orderCard, spacing } from '@/theme';

const person = ({ client }: AvailableOrder) => ({ name: client.firstName, deletedAt: client.deletedAt });

const Photo = ({ order, size }: { order: AvailableOrder; size: number }) => (
  <Avatar
    name={order.client.firstName}
    photoUrl={order.client.photoUrl}
    size={size}
    round
    tint={colors.purpleLight}
    deleted={isDeleted(order.client)}
  />
);

/**
 * An order sent straight to this professional: it has a card of its own, with the time left to answer on top and the button to
 * do it. The rest (stars of the client, photos, refusing it) is on the screen of the order, which the card opens.
 */
export function DirectOrderCard({ order }: { order: AvailableOrder }) {
  const { me } = useSession();
  // Without a subscription the order that came before stays on the list, but cannot be answered with a quote.
  const subscribed = me?.professional?.subscriptionActive ?? true;
  return (
    <Sticker top={{ color: colors.purple, content: <DirectLine expiresAt={order.expires_at} /> }}>
      <Pressable
        onPress={() => router.push(`/orders/${order.id}`)}
        accessibilityRole="button"
        style={({ pressed }) => ({
          padding: orderCard.padding,
          gap: orderCard.gap,
          backgroundColor: pressed ? colors.lavender : colors.white,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Photo order={order} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="h3" numberOfLines={1}>
              {order.category}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {personFirstName(person(order), 'Cliente')}, {order.neighborhood}
            </AppText>
          </View>
          <ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />
        </View>
        <AppText numberOfLines={3}>{order.description}</AppText>
        <AppText variant="small" style={{ fontWeight: '700' }}>
          {wantedBy(order.start_by)}
        </AppText>
      </Pressable>
      <View style={{ paddingHorizontal: orderCard.padding, paddingBottom: orderCard.padding }}>
        <Button
          label={subscribed ? 'Enviar orçamento' : 'Assinar para responder'}
          icon={subscribed ? Send : CreditCard}
          compact
          flat
          variant="secondary"
          onPress={() => router.push(subscribed ? `/pro/quote/${order.id}` : '/pro/subscription')}
        />
      </View>
    </Sticker>
  );
}

function DirectLine({ expiresAt }: { expiresAt: string | null }) {
  return (
    <>
      <AppText variant="label" color={colors.white} style={{ flex: 1 }}>
        Direto para você
      </AppText>
      {expiresAt && (
        <>
          <Hourglass size={14} color={colors.white} strokeWidth={2.5} />
          <FittedText variant="small" color={colors.white} style={{ fontWeight: '700' }}>
            {timeLeft(expiresAt)}
          </FittedText>
        </>
      )}
    </>
  );
}

/** The open orders of the region, in one card: what it is, where and until when. Each opens the order, with the rest and the button to send a quote. */
export function OpenOrders({ orders }: { orders: AvailableOrder[] }) {
  return (
    <ListCard>
      {orders.map((o) => (
        <ListRow
          key={o.id}
          left={<Photo order={o} size={48} />}
          title={o.category}
          detail={o.description}
          note={`${o.neighborhood}, ${wantedBy(o.start_by).toLowerCase()}`}
          status={o.quote_count >= MAX_QUOTES_PER_ORDER ? { label: 'Vagas esgotadas', color: colors.category.coral } : undefined}
          onPress={() => router.push(`/orders/${o.id}`)}
        />
      ))}
    </ListCard>
  );
}
