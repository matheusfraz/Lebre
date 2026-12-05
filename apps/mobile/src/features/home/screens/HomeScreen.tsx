import { useSession } from '@/features/auth/session';
import { ClientHomeScreen } from './ClientHomeScreen';
import { ProHomeScreen } from './ProHomeScreen';

/** The first tab shows the client or the professional home, following the current mode. */
export function HomeScreen() {
  const { mode, me } = useSession();
  return mode === 'professional' && me?.professional ? <ProHomeScreen /> : <ClientHomeScreen />;
}
