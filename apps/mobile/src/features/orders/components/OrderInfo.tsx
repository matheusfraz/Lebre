import { MAX_QUOTES_PER_ORDER, type OrderDetail } from '@lebre/shared';
import { CalendarPlus, Hourglass, MapPin, MessageSquareText, Send, Users, Zap, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { firstName, formatWhen, isUrgent, timeLeft } from '@/lib/format';
import { categoryStyle, colors, radius, spacing } from '@/theme';

interface OrderInfoProps {
  order: OrderDetail;
  /** Quotes received so far (owner only). */
  quoteCount?: number;
  /** Who is looking: the client who made it (default) or the professional. */
  viewer?: 'client' | 'professional';
}

/** Everything the client wrote in the order, plus its dates and deadlines. */
export function OrderInfo({ order: o, quoteCount, viewer = 'client' }: OrderInfoProps) {
  const pro = viewer === 'professional';
  const { icon: CategoryIcon, color } = categoryStyle(o.category.slug);
  const direct = o.type === 'DIRECT';
  const open = o.status === 'OPEN' || o.status === 'NEGOTIATING';
  const target = pro ? 'Você' : firstName(o.targetProfessional?.user.name) || 'O profissional';
  const deadline = deadlineText(o, target, open);
  const address = o.address.text
    ? `${o.address.text}${o.address.complement ? ` (${o.address.complement})` : ''}\n${o.address.neighborhood}, ${o.address.city}`
    : `${o.address.neighborhood}, ${o.address.city}`;

  return (
    <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: radius.sm,
            borderWidth: 2,
            borderColor: colors.ink,
            backgroundColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CategoryIcon size={22} color={colors.ink} strokeWidth={2.5} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color={colors.muted}>
            CATEGORIA
          </AppText>
          <AppText variant="h3">{o.category.name}</AppText>
        </View>
      </View>

      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.muted}>
          {pro ? 'O QUE O CLIENTE PEDIU' : 'O QUE VOCÊ PEDIU'}
        </AppText>
        <AppText>{o.description}</AppText>
      </View>

      <View style={{ height: 2, backgroundColor: colors.gridLine }} />

      {(open || o.status === 'EXPIRED') && isUrgent(o.urgentUntil) && (
        <Row icon={Zap} label="Pedido urgente" highlight>
          Começar até {formatWhen(o.urgentUntil)}
        </Row>
      )}
      <Row icon={CalendarPlus} label="Pedido feito">
        {formatWhen(o.createdAt)}
      </Row>
      {deadline && (
        <Row icon={Hourglass} label={deadline.label} highlight={deadline.highlight}>
          {deadline.value}
        </Row>
      )}
      {!direct && quoteCount !== undefined && (
        <Row icon={MessageSquareText} label="Orçamentos">
          {quoteCount} de {MAX_QUOTES_PER_ORDER} recebidos
        </Row>
      )}
      <Row icon={direct ? Send : Users} label="Tipo de pedido">
        {direct ? `Direto, só para ${pro ? 'você' : target}` : `Aberto, até ${MAX_QUOTES_PER_ORDER} profissionais`}
      </Row>
      <Row icon={MapPin} label="Endereço">
        {address}
      </Row>
    </Sticker>
  );
}

function deadlineText(o: OrderDetail, target: string, open: boolean): { label: string; value: string; highlight?: boolean } | null {
  if (!o.expiresAt) return null;
  const when = formatWhen(o.expiresAt);
  if (o.type === 'DIRECT') {
    if (o.status === 'EXPIRED') return { label: 'Prazo de resposta', value: `Encerrou ${when}. ${target} não respondeu.`, highlight: true };
    if (open) return { label: 'Prazo de resposta', value: `${target} responde até ${when} (${timeLeft(o.expiresAt)})`, highlight: true };
    return null;
  }
  if (open) return { label: 'Recebe orçamentos até', value: `${when} (${timeLeft(o.expiresAt)})`, highlight: true };
  if (o.status === 'EXPIRED') return { label: 'Prazo para orçamentos', value: `Encerrou ${when}` };
  return null;
}

function Row({ icon: Icon, label, children, highlight }: { icon: LucideIcon; label: string; children: ReactNode; highlight?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: radius.sm,
          borderWidth: 2,
          borderColor: colors.ink,
          backgroundColor: highlight ? colors.yellow : colors.lavender,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={16} color={colors.ink} strokeWidth={2.5} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="small" color={colors.muted}>
          {label}
        </AppText>
        <AppText style={{ fontWeight: '700' }}>{children}</AppText>
      </View>
    </View>
  );
}
