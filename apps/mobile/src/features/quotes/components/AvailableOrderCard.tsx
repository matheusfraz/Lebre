import { MAX_QUOTES_PER_ORDER, type AvailableOrder, type ClientCard, type ClientRating as Rating } from '@lebre/shared';
import { router } from 'expo-router';
import { CircleX, Clock, Hourglass, type LucideIcon, MapPin, Send, Sparkles, Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Avatar, Badge, Button, CategoryIcon, FittedText, SlotsBar, Sticker } from '@/components';
import { DELETED_ACCOUNT, isDeleted, timeAgo, timeLeft, urgencyLabel } from '@/lib/format';
import { border, colors, spacing } from '@/theme';

/**
 * An order released to the professional. It opens with who asked, as in ride apps (first name, photo and stars),
 * beside the icon of the category. One sent straight to this professional has a purple line on top with the time left
 * to answer, and the shadow that makes it stand out; an open one shows how many quote slots are taken.
 */
export function AvailableOrderCard({ order }: { order: AvailableOrder }) {
  const direct = order.type === 'DIRECT';
  const filled = Math.min(order.quote_count, MAX_QUOTES_PER_ORDER);
  const full = filled >= MAX_QUOTES_PER_ORDER;
  return (
    <Sticker shadow={direct}>
      {direct && <DirectLine expiresAt={order.expires_at} />}
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <ClientHeader client={order.client} rating={order.clientRating} />
          </View>
          <CategoryIcon slug={order.categorySlug} size={42} />
        </View>
        <View style={{ gap: 4 }}>
          <AppText variant="small" color={colors.muted}>
            <AppText variant="small" style={{ fontWeight: '800' }}>
              {order.category}
            </AppText>{' '}
            · {timeAgo(order.created_at)}
          </AppText>
          <AppText>{order.description}</AppText>
        </View>
        <View style={{ flexDirection: 'row', columnGap: spacing.lg, rowGap: 4, flexWrap: 'wrap' }}>
          <Meta icon={MapPin} text={order.neighborhood} />
          <Meta icon={Clock} text={urgencyLabel[order.urgency]} />
        </View>
        {!direct && (
          <View style={{ gap: 6 }}>
            <SlotsBar filled={filled} total={MAX_QUOTES_PER_ORDER} />
            <AppText variant="small" style={{ fontWeight: '700' }}>
              {filled} de {MAX_QUOTES_PER_ORDER} vagas preenchidas
            </AppText>
          </View>
        )}
        <Button
          label={full ? 'Vagas esgotadas' : 'Enviar orçamento'}
          icon={full ? undefined : Send}
          compact
          flat
          variant="secondary"
          disabled={full}
          onPress={() => router.push(`/pro/quote/${order.id}`)}
        />
      </View>
    </Sticker>
  );
}

function DirectLine({ expiresAt }: { expiresAt: string | null }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.lg,
        backgroundColor: colors.purple,
        borderBottomWidth: border.width,
        borderColor: border.color,
      }}
    >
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
    </View>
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
      <Avatar name={client.firstName} photoUrl={client.photoUrl} size={46} round deleted={isDeleted(client)} />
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
