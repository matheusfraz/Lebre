import type { BookingDetail } from '@lebre/shared';
import { MapPin } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, ServiceDay, Sticker } from '@/components';
import { formatClock, formatSchedule } from '@/lib/format';
import { colors, spacing } from '@/theme';

interface ServiceTicketProps {
  booking: BookingDetail;
  isPro: boolean;
  /** The parts under the address, split by dashed lines: the code, who is on the other side, what can be done. */
  children: ReactNode;
}

/** Under the day: the booked hour, then when it started and when the professional finished, while it is under way. */
function moment(b: BookingDetail): string | undefined {
  if (b.status !== 'SCHEDULED') return undefined;
  const { completedByProAt: finished, startedAt } = b;
  if (finished) {
    const sameDay = new Date(finished).toDateString() === new Date(b.scheduledStart).toDateString();
    return sameDay ? `terminou às ${formatClock(finished)}` : `terminou em ${formatSchedule(finished)}`;
  }
  return startedAt ? `começou às ${formatClock(startedAt)}` : undefined;
}

/** A booked service in one card, like a receipt: the day on top, then where, then its parts. */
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
            <ServiceDay start={b.scheduledStart} detail={moment(b)} onColor />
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
      {Children.toArray(children).map((part, i) => (
        <View key={i}>
          <Perforation />
          <View style={{ padding: spacing.lg, gap: spacing.md }}>{part}</View>
        </View>
      ))}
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
