import { BusinessRules } from '../../config/business-rules';

const DAY_MS = 86_400_000;

export interface SubscriptionStanding {
  status: string;
  trialEndsAt: Date;
  overdueSince: Date | null;
  /** Card or Pix set up in Asaas: at the end of the free period the first charge is on its way. */
  asaasSubscriptionId: string | null;
  /** Cancelled with a month already paid, or paid through a store: works until this moment, midnight after the last day. */
  accessUntil: Date | null;
  /** Card registered before the identity was verified, not charged yet. */
  chargeOnHold: boolean;
}

/**
 * Same rule as `listedProfessional` in ranking.sql.ts. In good standing:
 * - free period still running;
 * - free period over with a card or Pix set up, for up to the grace days, while the first charge is paid and
 *   confirmed (the webhook then makes it ACTIVE, or OVERDUE with the grace counted from the due date);
 * - card registered while waiting for the verification, whose first charge is still being brought to its day after the
 *   approval (a minute, normally): the professional did their part;
 * - paid, or payment late for less than the grace days;
 * - cancelled, until the end of the last day of the month already paid;
 * - paid through the App Store or Google Play (PREPAID), until the end of what was paid.
 * Not while awaiting the first Pix with no free or paid time left (AWAITING_PAYMENT).
 * Outside it the professional is paused: no new orders, not shown in searches, and no quotes, not even for a direct
 * order that arrived before. Services booked go on to the end, and a quote already sent can still be accepted by the
 * client. Profile, ratings and verification stay, so paying again brings everything back at once.
 */
export function subscriptionInGoodStanding(s: SubscriptionStanding | null | undefined, now = Date.now()): boolean {
  if (!s) return false;
  const grace = BusinessRules.OVERDUE_GRACE_DAYS * DAY_MS;
  if (s.status === 'TRIAL' && s.asaasSubscriptionId && s.chargeOnHold) return true;
  if (s.status === 'TRIAL') return s.trialEndsAt.getTime() > (s.asaasSubscriptionId ? now - grace : now);
  if (s.status === 'ACTIVE') return true;
  if (s.status === 'OVERDUE') return !!s.overdueSince && s.overdueSince.getTime() > now - grace;
  if (s.status === 'CANCELLED' || s.status === 'PREPAID') return !!s.accessUntil && s.accessUntil.getTime() > now;
  return false;
}

/** The fields `subscriptionInGoodStanding` needs, for a Prisma `select`. */
export const standingSelect = {
  status: true,
  trialEndsAt: true,
  overdueSince: true,
  asaasSubscriptionId: true,
  accessUntil: true,
  chargeOnHold: true,
} as const;
