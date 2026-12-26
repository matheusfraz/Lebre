import type { OrderDetail } from '@lebre/shared';
import { RotateCcw } from 'lucide-react-native';
import { AppText, Button } from '@/components';
import { colors } from '@/theme';

interface ReopenButtonProps {
  order: Pick<OrderDetail, 'category' | 'startWithinDays'>;
  loading: boolean;
  onPress: () => void;
}

/** The way back for an order that ended without a service, whoever ended it. Nothing is written again. */
export function ReopenButton({ order: o, loading, onPress }: ReopenButtonProps) {
  return (
    <>
      <Button flat label="Reabrir pedido" icon={RotateCcw} loading={loading} onPress={onPress} />
      <AppText variant="small" color={colors.muted}>
        O mesmo pedido vai para todos os profissionais de {o.category.name} da sua cidade.
        {o.startWithinDays ? ` O prazo de ${o.startWithinDays} dias conta de novo.` : ''}
      </AppText>
    </>
  );
}
