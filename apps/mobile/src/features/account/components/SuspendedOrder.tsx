import type { AccountSuspension } from '@lebre/shared';
import { Header, Screen } from '@/components';
import { SuspensionCard } from './SuspensionCard';

/** In place of the form of a new order. */
export function SuspendedOrder({ suspension }: { suspension: AccountSuspension }) {
  return (
    <Screen>
      <Header title="Novo pedido" />
      <SuspensionCard suspension={suspension} text="Você pode fazer pedidos de novo depois desse dia." />
    </Screen>
  );
}
