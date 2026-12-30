import {
  Bell,
  Briefcase,
  CalendarDays,
  CircleCheck,
  FileText,
  IdCard,
  Lock,
  type LucideIcon,
  RotateCcw,
  Star,
  TriangleAlert,
  UserPlus,
  Wallet,
  Wrench,
  X,
} from 'lucide-react-native';
import { colors } from '@/theme';

interface NotificationStyle {
  icon: LucideIcon;
  color: string;
}

const { yellow, mint, sky, coral } = colors.category;
const lilac = colors.purpleLight;

/** By the `type` the API gives each one (`NotificationType` in its notifications.service.ts). */
const styles: Record<string, NotificationStyle> = {
  'order.available': { icon: Briefcase, color: lilac },
  'order.direct': { icon: Briefcase, color: lilac },
  'order.direct_expiring': { icon: Briefcase, color: yellow },
  'order.direct_declined': { icon: RotateCcw, color: coral },
  'order.no_quotes': { icon: RotateCcw, color: coral },
  'order.deadline_passed': { icon: RotateCcw, color: coral },
  'order.cancelled': { icon: X, color: coral },
  'quote.created': { icon: FileText, color: lilac },
  'quote.accepted': { icon: CircleCheck, color: mint },
  'quote.rejected': { icon: FileText, color: coral },
  'quote.start_passed': { icon: CalendarDays, color: coral },
  'booking.reminder': { icon: CalendarDays, color: sky },
  'booking.started': { icon: Wrench, color: mint },
  'booking.completed': { icon: Star, color: yellow },
  'booking.not_done': { icon: Wrench, color: yellow },
  'booking.not_started': { icon: X, color: coral },
  'booking.cancelled': { icon: X, color: coral },
  'review.available': { icon: Star, color: yellow },
  'review.received': { icon: Star, color: yellow },
  'account.warning': { icon: TriangleAlert, color: yellow },
  'account.suspended': { icon: Lock, color: coral },
  'account.restored': { icon: CircleCheck, color: mint },
  'demand.professional_available': { icon: UserPlus, color: mint },
};

export function notificationStyle(type: string): NotificationStyle {
  if (type.startsWith('subscription.')) return { icon: Wallet, color: sky };
  if (type.startsWith('verification.')) return { icon: IdCard, color: type === 'verification.approved' ? mint : coral };
  return styles[type] ?? { icon: Bell, color: lilac };
}
