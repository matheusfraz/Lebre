import { BusinessRules } from '../../config/business-rules';

export interface SubscriptionStanding {
  status: string;
  trialEndsAt: Date;
  overdueSince: Date | null;
}

/**
 * Same rule as `listedProfessional` in ranking.sql.ts: free period still running, paid, or payment late for
 * less than the grace days. Outside it the professional is paused: no new orders or quotes, the "Trabalho"
 * tab keeps only the services booked before, and the app works as for a client. Profile, ratings and
 * verification stay, so registering the card brings everything back at once.
 */
export function subscriptionInGoodStanding(s: SubscriptionStanding | null | undefined, now = Date.now()): boolean {
  if (!s) return false;
  if (s.status === 'TRIAL') return s.trialEndsAt.getTime() > now;
  if (s.status === 'ACTIVE') return true;
  if (s.status === 'OVERDUE') return !!s.overdueSince && s.overdueSince.getTime() > now - BusinessRules.OVERDUE_GRACE_DAYS * 86_400_000;
  return false;
}
