import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';

const W = BusinessRules.RANKING_WEIGHTS;

/**
 * SQL fragments shared by the client search (showcase) and the order waves.
 * Prisma does not understand PostGIS, so these queries are written by hand.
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

/** Point from latitude/longitude parameters. */
export const point = (latitude: number, longitude: number) =>
  Prisma.sql`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography`;

/** Distance in meters from the professional's base to the given point. */
export const distanceMeters = (target: Prisma.Sql) => Prisma.sql`ST_Distance(p.base_location, ${target})`;

/** Within the professional's own service radius. */
export const withinRadius = (target: Prisma.Sql) =>
  Prisma.sql`ST_DWithin(p.base_location, ${target}, p.radius_km * 1000)`;

/**
 * Ranking score from 0 to 100: distance (closer is better), adjusted rating,
 * response speed (up to 4 h) and opportunity share (fewer jobs this month is better).
 */
export const score = (target: Prisma.Sql) => Prisma.sql`(
  ${W.distance} * GREATEST(0, 1 - ${distanceMeters(target)} / (p.radius_km * 1000.0))
  + ${W.rating} * COALESCE(m.adjusted_rating, 0) / 5.0
  + ${W.responseSpeed} * (1 - LEAST(COALESCE(m.avg_response_minutes, 240), 240) / 240.0)
  + ${W.opportunity} * (1 - LEAST(COALESCE(m.opportunity_share, 0), 1))
)`;
