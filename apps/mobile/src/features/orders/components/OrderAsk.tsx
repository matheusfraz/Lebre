import { MAX_QUOTES_PER_ORDER, type OrderDetail } from '@lebre/shared';
import { CalendarClock, MapPin, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, KeptBadge, Sticker } from '@/components';
import { ClientHeader } from '@/features/quotes/components/ClientHeader';
import { formatDay, formatWhen, type orderStatusForPro, timeAgo, timeLeft, wantedBy } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { PhotoGallery } from './PhotoGallery';

interface OrderAskProps {
  order: OrderDetail;
  status: ReturnType<typeof orderStatusForPro>;
  /** Quotes an open order already has. */
  taken?: number;
}

/** What a professional needs to decide on a quote, in one card: what, until when, where, the photos and who asks. The rest is one small line. */
export function OrderAsk({ order: o, status, taken }: OrderAskProps) {
  const { address: a } = o;
  const area = `${a.neighborhood}, ${a.city}`;
  const street = a.text && `${a.text}${a.complement ? ` (${a.complement})` : ''}`;
  const open = o.status === 'OPEN' || o.status === 'NEGOTIATING';
  const rest = [
    taken !== undefined && `${Math.min(taken, MAX_QUOTES_PER_ORDER)} de ${MAX_QUOTES_PER_ORDER} vagas preenchidas.`,
    open &&
      o.expiresAt &&
      (o.type === 'DIRECT'
        ? `Pedido só para você. Responda até ${formatWhen(o.expiresAt)} (${timeLeft(o.expiresAt)}).`
        : `Recebe orçamentos até ${formatWhen(o.expiresAt)}.`),
  ].filter(Boolean);

  return (
    <Sticker
      top={{
        color: status.color,
        content: (
          <>
            {status.icon && <status.icon size={20} color={colors.ink} strokeWidth={2.5} />}
            <AppText variant="label" style={{ flex: 1 }}>
              {status.label}
            </AppText>
            <AppText variant="small">{timeAgo(o.createdAt)}</AppText>
          </>
        ),
      }}
    >
      <View style={{ padding: spacing.lg, gap: spacing.lg }}>
        <AppText variant="h3" style={{ lineHeight: 25 }}>
          {o.description}
        </AppText>
        <View style={{ gap: 10 }}>
          <Fact icon={CalendarClock} text={o.startBy ? `Fazer até ${formatDay(o.startBy)}` : wantedBy(null)} />
          <Fact icon={MapPin} text={street ?? area} detail={street ? area : undefined} />
        </View>
        {o.photoUrls.length > 0 && <PhotoGallery photos={o.photoUrls} />}
      </View>
      {o.client && (
        <View style={{ padding: spacing.lg, gap: spacing.md, borderTopWidth: 2, borderColor: colors.gridLine }}>
          <ClientHeader client={o.client} rating={o.clientRating} />
          <KeptBadge percent={o.clientKeptPercent} plain />
        </View>
      )}
      {rest.length > 0 && (
        <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md, backgroundColor: colors.lavender }}>
          <AppText variant="small" color={colors.muted}>
            {rest.join(' ')}
          </AppText>
        </View>
      )}
    </Sticker>
  );
}

function Fact({ icon: Icon, text, detail }: { icon: LucideIcon; text: string; detail?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Icon size={22} color={colors.ink} strokeWidth={2.5} />
      <View style={{ flex: 1 }}>
        <AppText variant="label">{text}</AppText>
        {detail && (
          <AppText variant="small" color={colors.muted}>
            {detail}
          </AppText>
        )}
      </View>
    </View>
  );
}
