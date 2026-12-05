import { Redirect } from 'expo-router';
import { useSession } from '@/features/auth/session';

export default function Index() {
  const { status } = useSession();
  return <Redirect href={status === 'signedIn' ? '/home' : '/welcome'} />;
}
