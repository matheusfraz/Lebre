import type { AppNotification } from '@lebre/shared';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components';
import { formatDay } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { notificationStyle } from '../notification-style';

/** "agora", "5 min", "2 h" today; then "ontem" and the date. */
function arrivedAt(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60_000));
    if (minutes < 1) return 'agora';
    return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`;
  }
  now.setDate(now.getDate() - 1);
  return date.toDateString() === now.toDateString() ? 'ontem' : formatDay(iso);
}

interface NotificationRowProps {
  notification: AppNotification;
  /** Without it there is no screen to open. */
  onPress?: () => void;
}

export function NotificationRow({ notification: n, onPress }: NotificationRowProps) {
  const { icon: Icon, color } = notificationStyle(n.data.type);
  const when = arrivedAt(n.createdAt);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${n.unread ? 'Nova. ' : ''}${n.title}. ${n.body}. ${when}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: 13,
        paddingHorizontal: 14,
        borderBottomWidth: 2,
        borderColor: colors.purpleSoft,
        backgroundColor: pressed ? colors.lavender : n.unread ? colors.yellowSoft : colors.white,
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          borderWidth: 2,
          borderColor: colors.ink,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={20} color={colors.ink} strokeWidth={2.3} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppText variant="label" style={{ flex: 1 }}>
            {n.title}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {when}
          </AppText>
        </View>
        {!!n.body && (
          <AppText variant="small" color={colors.muted} numberOfLines={3}>
            {n.body}
          </AppText>
        )}
      </View>
      {n.unread && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.purple }} />}
    </Pressable>
  );
}
