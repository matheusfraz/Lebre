import type { ProfessionalStatus } from '@lebre/shared';
import { Badge } from '@/components';
import { colors } from '@/theme';

const AVAILABILITY = {
  AVAILABLE: { label: 'Disponível', color: colors.category.mint, dotColor: colors.success },
  BUSY: { label: 'Ocupado', color: colors.category.coral, dotColor: colors.danger },
  // Suspended by the admin. The others only see that they take nothing new for now.
  SUSPENDED: { label: 'Indisponível', color: colors.gridLine, dotColor: colors.subtle },
} as const;

/** Whether a professional takes new services now, once that is loaded. */
export function AvailabilityBadge({ status }: { status: ProfessionalStatus | undefined }) {
  return status ? <Badge {...AVAILABILITY[status]} /> : null;
}
