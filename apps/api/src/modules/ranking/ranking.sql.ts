import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';
import { inGoodStandingSql } from '../sanctions/account-standing';

const W = BusinessRules.RANKING_WEIGHTS;

/**
 * SQL fragments shared by the client search (showcase and by name) and the order waves.
 * These queries are written by hand (raw SQL).
 * They expect the professional_profiles table aliased as `p`, professional_metrics as `m`
 * and subscriptions as `s`.
 */

/**
 * Subscription in good standing, same rule as `subscriptionInGoodStanding` in subscriptions/standing.ts: free
 * period (with a card, up to the grace days after it while the first charge is confirmed, or on hold since before the
 * approval), paid, overdue within
 * the grace days, or cancelled or paid through a store with time already paid.
 */
const subscriptionInGoodStanding = Prisma.sql`(
  (s.status = 'TRIAL' AND s.trial_ends_at > now())
  OR (s.status = 'TRIAL' AND s.asaas_subscription_id IS NOT NULL AND s.charge_on_hold)
  OR (s.status = 'TRIAL' AND s.asaas_subscription_id IS NOT NULL
      AND s.trial_ends_at > now() - make_interval(days => ${BusinessRules.OVERDUE_GRACE_DAYS}))
  OR s.status = 'ACTIVE'
  OR (s.status = 'OVERDUE' AND s.overdue_since > now() - make_interval(days => ${BusinessRules.OVERDUE_GRACE_DAYS}))
  OR (s.status IN ('CANCELLED', 'PREPAID') AND s.access_until > now())
)`;

/**
 * Verified, not suspended or banned, subscription in good standing: who the search by name shows.
 * Busy or on leave still count (their profile says so).
 */
export const listedProfessional = Prisma.sql`
  p.verified_at IS NOT NULL
  AND p.status <> 'SUSPENDED'
  AND ${inGoodStandingSql(Prisma.sql`p.user_id`)}
  AND ${subscriptionInGoodStanding}
`;

/** Professional can receive work: listed (see above), available and not on leave. */
export const eligibleProfessional = Prisma.sql`
  ${listedProfessional}
  AND p.status = 'AVAILABLE'
  AND p.on_leave = false
`;

/** Serves this city: compared by id (IBGE code), so cities with the same name in other states never match. */
export const inCity = (cityId: Prisma.Sql) => Prisma.sql`p.city_id = ${cityId}`;

/**
 * Ranking score from 0 to 100: adjusted rating, response speed (up to 4 h) and opportunity share
 * (fewer jobs this month is better). Everyone ranked serves the same city, so distance is not part of it.
 */
export const score = Prisma.sql`(
  ${W.rating} * COALESCE(m.adjusted_rating, 0) / 5.0
  + ${W.responseSpeed} * (1 - LEAST(COALESCE(m.avg_response_minutes, 240), 240) / 240.0)
  + ${W.opportunity} * (1 - LEAST(COALESCE(m.opportunity_share, 0), 1))
)`;
