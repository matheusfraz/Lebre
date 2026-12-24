import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useSession } from '@/features/auth/session';
import { useNotificationTaps } from '@/lib/push';

export default function TabsLayout() {
  const { me } = useSession();
  useNotificationTaps();
  // Everyone gets the client tabs, and every professional "Trabalho": before the approval it shows what is missing, and
  // without a subscription what they already had, with the invitation to come back.
  const pro = !!me?.professional;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="home" options={{ title: 'Início' }} />
      <Tabs.Screen name="orders" options={{ title: 'Pedidos' }} />
      <Tabs.Screen name="work" options={{ title: 'Trabalho', href: pro ? undefined : null }} />
      <Tabs.Screen name="chats" options={{ title: 'Conversas' }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
