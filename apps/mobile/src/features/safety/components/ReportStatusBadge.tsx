import type { MyReport } from '@lebre/shared';
import { Badge } from '@/components';
import { colors } from '@/theme';

/** "Em análise" or "Analisada". How it ended is never shown to who reported. */
export function ReportStatusBadge({ status }: Pick<MyReport, 'status'>) {
  return status === 'OPEN' ? <Badge label="Em análise" /> : <Badge label="Analisada" color={colors.purpleSoft} />;
}
