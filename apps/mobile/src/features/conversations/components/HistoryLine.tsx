import { Ban, CalendarX, Check, CircleX, ClipboardList, Clock, Handshake, ReceiptText, Undo2, type LucideIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { AppText } from '@/components';
import { formatTime } from '@/lib/format';
import { colors, radius } from '@/theme';
import type { HistoryKind, TimelineItem } from '../timeline';

const ICONS: Record<HistoryKind, LucideIcon> = {
  ORDER: ClipboardList,
  QUOTE_SENT: ReceiptText,
  QUOTE_REJECTED: CircleX,
  QUOTE_WITHDRAWN: Undo2,
  QUOTE_ACCEPTED: Handshake,
  ORDER_EXPIRED: Clock,
  ORDER_DECLINED: Ban,
  ORDER_CANCELLED: CircleX,
  BOOKING_CANCELLED: CircleX,
  SERVICE_DONE: Check,
  SERVICE_MISSED: CalendarX,
};

/** A step of an order between the messages: a thin line in the middle, so the talk stays easy to follow. Tap to open the order or the service. */
export function HistoryLine({ item, onPress }: { item: Extract<TimelineItem, { type: 'history' }>; onPress?: () => void }) {
  const Icon = ICONS[item.kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${item.text}, ${formatTime(item.at)}`}
      hitSlop={4}
      style={({ pressed }) => ({
        alignSelf: 'center',
        maxWidth: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        paddingVertical: 7,
        paddingHorizontal: 6,
        borderRadius: radius.sm,
        backgroundColor: pressed ? colors.purpleLight : 'transparent',
      })}
    >
      <Icon size={16} color={colors.muted} strokeWidth={2.4} style={{ flexShrink: 0 }} />
      <AppText variant="small" color={colors.muted} style={{ flexShrink: 1, fontSize: 13.5, fontWeight: '600' }}>
        {item.text}
        {/* In the same text: a long line breaks around it instead of leaving it a column of its own. */}
        <AppText variant="small" color={colors.muted} style={{ fontSize: 12.5 }}>
          {`\u00A0\u00A0${formatTime(item.at)}`}
        </AppText>
      </AppText>
    </Pressable>
  );
}
