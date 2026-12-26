import type { BookingDetail } from '@lebre/shared';
import { MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, ServiceDay, Sticker } from '@/components';
import { colors, spacing } from '@/theme';

interface ServiceTicketProps {
  booking: BookingDetail;
  isPro: boolean;
  /** Who is on the other side and what can be done. */
  children: ReactNode;
}

/** A booked service in one card, like a receipt: the day on top, then where, then who. */
export function ServiceTicket({ booking: b, isPro, children }: ServiceTicketProps) {
  const { address } = b.order;
  const area = `${address.neighborhood}, ${address.city}`;
  const street = address.text && `${address.text}${address.complement ? ` (${address.complement})` : ''}`;
  // The client knows where they live: the street is enough.
  const where = isPro ? (street ?? area) : (address.text ?? area);

  return (
    <Sticker
      top={{
        color: b.status === 'SCHEDULED' ? colors.yellow : colors.purpleLight,
        content: (
          <View style={{ flex: 1, flexDirection: 'row', paddingVertical: 6 }}>
            <ServiceDay start={b.scheduledStart} onColor />
          </View>
        ),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 14 }}>
        <MapPin size={22} color={colors.ink} strokeWidth={2.5} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="label">{where}</AppText>
          {isPro && street && (
            <AppText variant="small" color={colors.muted}>
              {area}
            </AppText>
          )}
        </View>
      </View>
      <Perforation />
      <View style={{ padding: spacing.lg, gap: spacing.md }}>{children}</View>
    </Sticker>
  );
}

/** Drawn dash by dash: iPhone does not draw a dashed border on one side only. */
function Perforation() {
  return (
    <View style={{ flexDirection: 'row', gap: 5, height: 2.5, marginHorizontal: spacing.lg, overflow: 'hidden' }}>
      {Array.from({ length: 60 }, (_, i) => (
        <View key={i} style={{ width: 8, flexShrink: 0, backgroundColor: colors.purpleLight }} />
      ))}
    </View>
  );
}
