import { BusinessRules } from '../../config/business-rules';

const DAY_MS = 24 * 3600_000;

/** Midnight in Brasília (UTC-3, no daylight saving time since 2019) at the start of the day after the free period. */
export const FREE_PERIOD_END = new Date(new Date(`${BusinessRules.FREE_UNTIL}T00:00:00-03:00`).getTime() + DAY_MS);

/**
 * When a professional who starts now stops being free: the end of the free period, or right away once it
 * is over. Saved as the subscription's `trialEndsAt`; the first charge is on that day.
 */
export function trialEndFor(now = new Date()): Date {
  return now < FREE_PERIOD_END ? new Date(FREE_PERIOD_END) : now;
}
