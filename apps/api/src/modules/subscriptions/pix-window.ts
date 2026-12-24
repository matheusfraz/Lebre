import { BusinessRules } from '../../config/business-rules';
import { fromAsaasDate, toAsaasDate } from '../../integrations/asaas/asaas-dates';

const DAY_MS = 86_400_000;

/** Calendar days in Brasília from today to a date: 0 is today, negative is past. */
export function daysUntil(date: Date, now = new Date()): number {
  return Math.round((fromAsaasDate(toAsaasDate(date))!.getTime() - fromAsaasDate(toAsaasDate(now))!.getTime()) / DAY_MS);
}

export interface PixDue {
  dueDate: Date;
  /** Day the code of this charge shows up in the app. */
  opensAt: Date;
  /** The code can be seen and paid now. */
  open: boolean;
  overdue: boolean;
}

/** The Pix charge to pay next and whether its code is out yet; null for who does not pay by Pix. */
export function pixDueOf(
  s: { billingMethod: string | null; nextChargeAt: Date | null } | null | undefined,
  now = new Date(),
): PixDue | null {
  if (s?.billingMethod !== 'PIX' || !s.nextChargeAt) return null;
  const days = daysUntil(s.nextChargeAt, now);
  return {
    dueDate: s.nextChargeAt,
    opensAt: new Date(s.nextChargeAt.getTime() - BusinessRules.PIX_CODE_DAYS_BEFORE * DAY_MS),
    open: days <= BusinessRules.PIX_CODE_DAYS_BEFORE,
    overdue: days < 0,
  };
}
