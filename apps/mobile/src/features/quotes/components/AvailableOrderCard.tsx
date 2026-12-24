import { MAX_QUOTES_PER_ORDER, type AvailableOrder, type ClientCard, type ClientRating as Rating } from '@lebre/shared';
import { router } from 'expo-router';
import { CircleX, Clock, Hourglass, type LucideIcon, MapPin, Send, Sparkles, Star, UserCheck } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Avatar, Badge, Button, TicketCard } from '@/components';
import { DELETED_ACCOUNT, isDeleted, timeAgo, timeLeft, urgencyLabel } from '@/lib/format';
import { colors, spacing } from '@/theme';

/**
 * An order released to the professional, with how many quote slots are taken. The header shows the
 * category with its icon; the body opens with who asked, as in ride apps: first name, photo and stars.
 */
export function AvailableOrderCard({ order }: { order: AvailableOrder }) {
  const direct = order.type === 'DIRECT';
  const filled = Math.min(order.quote_count, MAX_QUOTES_PER_ORDER);
  const full = filled >= MAX_QUOTES_PER_ORDER;
  return (
    <TicketCard
      category={{ name: order.category, slug: order.categorySlug }}
      subtitle={timeAgo(order.created_at)}
      right={direct && order.expires_at ? <Badge label={timeLeft(order.expires_at)} color={colors.white} icon={Hourglass} /> : undefined}
      bodyColor={direct ? colors.yellowSoft : colors.white}
    >
      {direct && <Badge label="Pedido direto para você" color={colors.yellow} icon={UserCheck} />}
      <ClientHeader client={order.client} rating={order.clientRating} />
      <AppText>{order.description}</AppText>
      <View style={{ flexDirection: 'row', columnGap: spacing.lg, rowGap: 4, flexWrap: 'wrap' }}>
        <Meta icon={MapPin} text={order.neighborhood} />
        <Meta icon={Clock} text={urgencyLabel[order.urgency]} />
      </View>
      {!direct && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: MAX_QUOTES_PER_ORDER }, (_, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 10,
                  borderRadius: 5,
                  borderWidth: 2,
                  borderColor: colors.ink,
                  backgroundColor: i < filled ? colors.purple : colors.white,
                }}
              />
            ))}
          </View>
          <AppText variant="small" style={{ fontWeight: '700' }}>
            {filled} de {MAX_QUOTES_PER_ORDER} vagas preenchidas
          </AppText>
        </View>
      )}
      <Button
        label={full ? 'Vagas esgotadas' : 'Enviar orçamento'}
        icon={full ? undefined : Send}
        compact
        variant="secondary"
        disabled={full}
        onPress={() => router.push(`/pro/quote/${order.id}`)}
      />
    </TicketCard>
  );
}

function Meta({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon size={15} color={colors.muted} strokeWidth={2.5} />
      <AppText variant="small" color={colors.muted}>
        {text}
      </AppText>
    </View>
  );
}

/** How many booked services this client cancelled before, so the professional can decide. */
export function ClientCancellations({ count }: { count: number }) {
  return (
    <Badge
      label={`Cliente já cancelou ${count} ${count === 1 ? 'serviço agendado' : 'serviços agendados'}`}
      color={colors.category.coral}
      icon={CircleX}
    />
  );
}

/** Who asked: photo, first name and their stars as a client ("Novo no Lebre" below 3 ratings). */
export function ClientHeader({ client, rating, right }: { client: ClientCard; rating: Rating | null | undefined; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Avatar name={client.firstName} photoUrl={client.photoUrl} size={44} deleted={isDeleted(client)} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="h3" numberOfLines={1} color={isDeleted(client) ? colors.muted : undefined}>
          {isDeleted(client) ? DELETED_ACCOUNT : (client.firstName ?? 'Cliente')}
        </AppText>
        {isDeleted(client) ? null : rating?.average != null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Star size={15} color={colors.ink} fill={colors.yellow} strokeWidth={2} />
            <AppText variant="small" style={{ fontWeight: '800' }}>
              {rating.average.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              ({rating.count} {rating.count === 1 ? 'avaliação' : 'avaliações'})
            </AppText>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Sparkles size={14} color={colors.purple} strokeWidth={2.5} />
            <AppText variant="small" color={colors.purple} style={{ fontWeight: '700' }}>
              Novo no Lebre
            </AppText>
          </View>
        )}
      </View>
      {right && (
        <AppText variant="small" color={colors.muted}>
          {right}
        </AppText>
      )}
    </View>
  );
}
