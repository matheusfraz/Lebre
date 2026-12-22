import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useSession } from '@/features/auth/session';
import { useNotificationTaps } from '@/lib/push';

export default function TabsLayout() {
  const { me } = useSession();
  useNotificationTaps();
  // Everyone gets the client tabs. "Trabalho" is for professionals who take work (verified, subscription in good
  // standing or free period); before the approval it shows what is missing (send the documents, under review,
  // refused); and it stays for a paused one while services booked before are not finished.
  const professional = me?.professional;
  const pro = !!professional && (professional.working || !professional.verifiedAt || professional.activeJobs > 0);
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
