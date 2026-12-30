import type { ProfessionalStatus } from '@lebre/shared';
import { Briefcase } from 'lucide-react-native';
import { Badge } from '@/components';
import { colors } from '@/theme';

const AVAILABILITY = {
  AVAILABLE: { label: 'Disponível', color: colors.category.mint, dotColor: colors.success },
  BUSY: { label: 'Ocupado', color: colors.category.coral, dotColor: colors.danger },
  // Suspended by the admin. The others only see that they take nothing new for now.
  SUSPENDED: { label: 'Indisponível', color: colors.gridLine, dotColor: colors.subtle },
} as const;

/** "Profissional" and whether they take new services now, once that is loaded. */
export function ProfessionalBadges({ status }: { status: ProfessionalStatus | undefined }) {
  return (
    <>
      <Badge label="Profissional" color={colors.yellowSoft} icon={Briefcase} />
      {status && <Badge {...AVAILABILITY[status]} />}
    </>
  );
}
