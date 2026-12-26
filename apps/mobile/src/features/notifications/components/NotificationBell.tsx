import type { AppNotification } from '@lebre/shared';
import { type Href, router } from 'expo-router';
import { Bell, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, CountBadge, EmptyState, ErrorState, IconButton, Loading, SideDrawer } from '@/components';
import { screenOf } from '@/lib/push';
import { border, colors, spacing } from '@/theme';
import { useMarkNotificationsSeen, useNotifications } from '../api';
import { NotificationRow } from './NotificationRow';

/** The bell of the home screen: how many are new, and the panel with all of them. */
export function NotificationBell() {
  const insets = useSafeAreaInsets();
  const notifications = useNotifications();
  const { mutate: markSeen } = useMarkNotificationsSeen();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Href | null>(null);
  const list = notifications.data;
  const unread = list?.filter((n) => n.unread).length ?? 0;
  const newest = unread ? list?.[0]?.createdAt : undefined;

  // Seen when it closes, not when it opens: the new ones stay marked while the person reads.
  const close = useCallback(() => {
    setOpen(false);
    if (newest) markSeen(newest);
  }, [newest, markSeen]);

  const openPanel = () => {
    setOpen(true);
    void notifications.refetch();
  };
  const openScreen = (href: Href) => {
    setTarget(href);
    close();
  };
  const onClosed = () => {
    if (!target) return;
    setTarget(null);
    router.push(target);
  };
  const row = ({ item }: { item: AppNotification }) => {
    const href = screenOf(item.data);
    return <NotificationRow notification={item} onPress={href ? () => openScreen(href) : undefined} />;
  };

  return (
    <>
      <Pressable
        onPress={openPanel}
        accessibilityRole="button"
        accessibilityLabel={unread ? `Notificações, ${unread} ${unread === 1 ? 'nova' : 'novas'}` : 'Notificações'}
        hitSlop={8}
        style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}
      >
        <View>
          <Bell size={25} color={colors.white} strokeWidth={2.5} />
          {unread > 0 && <CountBadge count={unread} />}
        </View>
      </Pressable>
      <SideDrawer open={open} onClose={close} onClosed={onClosed}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingTop: insets.top + spacing.md,
            paddingBottom: spacing.lg,
            paddingHorizontal: spacing.lg,
            backgroundColor: colors.purple,
            borderBottomWidth: border.width,
            borderColor: border.color,
          }}
        >
          <AppText variant="h2" color={colors.white} accessibilityRole="header" style={{ flex: 1 }}>
            Notificações
          </AppText>
          <IconButton icon={X} size={40} label="Fechar" onPress={close} />
        </View>
        {list ? (
          <FlatList
            data={list}
            keyExtractor={(n) => n.id}
            renderItem={row}
            contentContainerStyle={{ paddingBottom: insets.bottom + spacing.lg }}
            ListEmptyComponent={
              <View style={{ padding: spacing.lg }}>
                <EmptyState title="Nada por aqui ainda" message="Os avisos dos seus pedidos e serviços aparecem aqui." />
              </View>
            }
          />
        ) : notifications.error ? (
          <View style={{ padding: spacing.lg }}>
            <ErrorState error={notifications.error} onRetry={() => void notifications.refetch()} />
          </View>
        ) : (
          <Loading />
        )}
      </SideDrawer>
    </>
  );
}
