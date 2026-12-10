import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';

const W = BusinessRules.RANKING_WEIGHTS;

/**
 * SQL fragments shared by the client search (showcase) and the order waves.
 * These queries are written by hand (raw SQL).
 * They expect the professional_profiles table aliased as `p`, professional_metrics as `m`
 * and subscriptions as `s`.
 */

/** Professional can receive work: available, verified, not suspended, not on leave, subscription in good standing. */
export const eligibleProfessional = Prisma.sql`
  p.status = 'AVAILABLE'
  AND p.verified_at IS NOT NULL
  AND p.on_leave = false
  AND (p.suspended_until IS NULL OR p.suspended_until < now())
  AND (
    (s.status = 'TRIAL' AND s.trial_ends_at > now())
    OR s.status = 'ACTIVE'
    OR (s.status = 'OVERDUE' AND s.overdue_since > now() - make_interval(days => ${BusinessRules.OVERDUE_GRACE_DAYS}))
  )
`;

/** Serves the city of the given SQL text (an address's city, a city parameter): same name, case aside. */
export const inCity = (city: Prisma.Sql) => Prisma.sql`lower(p.city) = lower(${city})`;

/**
 * Ranking score from 0 to 100: adjusted rating, response speed (up to 4 h) and opportunity share
 * (fewer jobs this month is better). Everyone ranked serves the same city, so distance is not part of it.
 */
export const score = Prisma.sql`(
  ${W.rating} * COALESCE(m.adjusted_rating, 0) / 5.0
  + ${W.responseSpeed} * (1 - LEAST(COALESCE(m.avg_response_minutes, 240), 240) / 240.0)
  + ${W.opportunity} * (1 - LEAST(COALESCE(m.opportunity_share, 0), 1))
)`;
