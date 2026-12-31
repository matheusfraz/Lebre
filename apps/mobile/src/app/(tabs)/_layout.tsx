import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { AccountNotice } from '@/features/account/components/AccountNotice';
import { useSession } from '@/features/auth/session';
import { isUnread, useConversations } from '@/features/conversations/api';
import { useAvailableOrders } from '@/features/quotes/api';
import { useNotificationTaps } from '@/lib/push';

export default function TabsLayout() {
  const { me } = useSession();
  useNotificationTaps();
  // Everyone gets the client tabs, and every professional "Trabalho": before the approval it shows what is missing, and
  // without a subscription what they already had, with the invitation to come back.
  const pro = !!me?.professional;
  // Direct orders waiting for an answer have a deadline: the tab says how many, wherever the person is in the app.
  const received = useAvailableOrders(!!me?.professional?.verifiedAt);
  const waiting = received.data?.filter((o) => o.type === 'DIRECT').length || undefined;
  const chats = useConversations();
  const unread = chats.data?.filter((c) => !c.blockedByMe && isUnread(c, me?.id)).length || undefined;
  return (
    <>
      <Tabs screenOptions={{ headerShown: false, animation: 'fade' }} tabBar={(props) => <TabBar {...props} />}>
        <Tabs.Screen name="home" options={{ title: 'Início' }} />
        <Tabs.Screen name="orders" options={{ title: 'Pedidos' }} />
        <Tabs.Screen name="work" options={{ title: 'Trabalho', href: pro ? undefined : null, tabBarBadge: waiting }} />
        <Tabs.Screen name="chats" options={{ title: 'Conversas', tabBarBadge: unread }} />
        <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
      </Tabs>
      <AccountNotice />
    </>
  );
}
