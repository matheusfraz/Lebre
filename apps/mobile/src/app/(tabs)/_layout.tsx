import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useSession } from '@/features/auth/session';

export default function TabsLayout() {
  const { me } = useSession();
  // Everyone gets the client tabs; professionals with the subscription in good standing (or in the free trial) also get "Trabalho".
  const pro = !!me?.professional?.subscriptionActive;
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
