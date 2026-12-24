import { BusinessRules } from '../../config/business-rules';

const START = BusinessRules.RANKING_STARTING_RATING;

interface Metrics {
  adjustedRating: number | null;
  ratingCount: number | null;
}

/**
 * The rating people see: the real average of the stars received, null without reviews (the app shows "Novo").
 * The metrics table keeps only the ranking's adjusted rating, so its starting reviews are taken back out here. That
 * keeps the average and the count from the same refresh.
 */
export function shownRating(metrics: Metrics | null) {
  const count = metrics?.ratingCount ?? 0;
  if (!count || metrics?.adjustedRating == null) return { rating: null, ratingCount: 0 };
  const stars = Math.round(metrics.adjustedRating * (count + START.reviews) - START.stars * START.reviews);
  return { rating: stars / count, ratingCount: count };
}

/** Same, in the shape of the profile and the quotes. The adjusted rating never leaves the API. */
export function shownMetrics(metrics: Metrics | null) {
  const { rating, ratingCount } = shownRating(metrics);
  return { averageRating: rating, ratingCount };
}
