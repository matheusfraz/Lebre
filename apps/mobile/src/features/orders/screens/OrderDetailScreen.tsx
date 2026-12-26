import { useLocalSearchParams } from 'expo-router';
import { ErrorState, Loading, StepsPage } from '@/components';
import { useSession } from '@/features/auth/session';
import { useOrder } from '../api';
import { ClientOrder } from '../components/ClientOrder';
import { ProOrder } from '../components/ProOrder';

/** One order: the client follows it step by step, a professional reads it to send a quote. */
export function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const order = useOrder(id);

  if (order.isLoading || order.error || !order.data)
    return (
      <StepsPage title="Pedido">
        {order.isLoading ? <Loading /> : <ErrorState error={order.error} onRetry={() => order.refetch()} />}
      </StepsPage>
    );
  const page = { order: order.data, refetch: order.refetch, refreshing: order.isRefetching };
  return order.data.clientId === me?.id ? <ClientOrder {...page} /> : <ProOrder {...page} />;
}
