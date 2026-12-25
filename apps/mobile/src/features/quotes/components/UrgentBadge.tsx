import { Zap } from 'lucide-react-native';
import { Badge } from '@/components';
import { formatWhen } from '@/lib/format';
import { colors } from '@/theme';

/** Tells the professional that the order is urgent and until when the service must start. */
export function UrgentBadge({ until }: { until: string }) {
  return <Badge label={`Urgente · até ${formatWhen(until)}`} color={colors.yellow} icon={Zap} />;
}
