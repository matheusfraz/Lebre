import { BusinessRules } from '../../config/business-rules';

const DAY_MS = 86_400_000;

export interface SubscriptionStanding {
  status: string;
  trialEndsAt: Date;
  overdueSince: Date | null;
  /** Card or Pix set up in Asaas: at the end of the free period the first charge is on its way. */
  asaasSubscriptionId: string | null;
  /** Cancelled with a month already paid: works until this moment, midnight after the last day. */
  accessUntil: Date | null;
}

/**
 * Same rule as `listedProfessional` in ranking.sql.ts. In good standing:
 * - free period still running;
 * - free period over with a card or Pix set up, for up to the grace days, while the first charge is paid and
 *   confirmed (the webhook then makes it ACTIVE, or OVERDUE with the grace counted from the due date);
 * - paid, or payment late for less than the grace days;
 * - cancelled, until the end of the last day of the month already paid.
 * Not while awaiting the first Pix with no free or paid time left (AWAITING_PAYMENT).
 * Outside it the professional is paused: no new orders. What they already had goes on to the end: services booked,
 * quotes sent (the client can still accept), and direct orders waiting for an answer. Profile, ratings and verification stay, so paying
 * again brings everything back at once.
 */
export function subscriptionInGoodStanding(s: SubscriptionStanding | null | undefined, now = Date.now()): boolean {
  if (!s) return false;
  const grace = BusinessRules.OVERDUE_GRACE_DAYS * DAY_MS;
  if (s.status === 'TRIAL') return s.trialEndsAt.getTime() > (s.asaasSubscriptionId ? now - grace : now);
  if (s.status === 'ACTIVE') return true;
  if (s.status === 'OVERDUE') return !!s.overdueSince && s.overdueSince.getTime() > now - grace;
  if (s.status === 'CANCELLED') return !!s.accessUntil && s.accessUntil.getTime() > now;
  return false;
}

/** The fields `subscriptionInGoodStanding` needs, for a Prisma `select`. */
export const standingSelect = {
  status: true,
  trialEndsAt: true,
  overdueSince: true,
  asaasSubscriptionId: true,
  accessUntil: true,
} as const;
