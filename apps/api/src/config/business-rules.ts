/**
 * Numbers that define how Lebre works. Kept in one place so a rule change is a one-line edit.
 * They can move to packages/shared once the mobile app needs them too.
 */
export const BusinessRules = {
  /** Maximum active quotes per open order. */
  MAX_QUOTES_PER_ORDER: 5,
  /** Simultaneous bookings per professional, by plan. */
  BOOKING_CAP: { STANDARD: 3, PLUS: 6 } as const,
  /** Professionals who see an open order in the first wave. */
  FIRST_WAVE_SIZE: 8,
  /** Time before an open order with fewer than 5 quotes is shown to every eligible professional. */
  SECOND_WAVE_AFTER_MS: 2 * 60 * 60 * 1000,
  /** Time a professional has to answer a direct order before it becomes an open order. */
  DIRECT_ORDER_DEADLINE_MS: 4 * 60 * 60 * 1000,
  /** No-quote escalation: delay before each stage (stage 1, 2 and 3). */
  NO_QUOTE_STAGE_DELAYS_MS: [2 * 3600_000, 22 * 3600_000, 48 * 3600_000] as const,
  /** First no-quote stage for urgent orders. */
  NO_QUOTE_FIRST_STAGE_URGENT_MS: 30 * 60 * 1000,
  /** Suggestions created for the admin queue in no-quote stage 2. */
  NO_QUOTE_SUGGESTIONS: 3,
  /** A completed booking is confirmed automatically if the client does not answer. */
  AUTO_CONFIRM_AFTER_MS: 7 * 24 * 3600_000,
  /** Two no-shows in this window suspend the professional from open orders. */
  NO_SHOW_WINDOW_MS: 30 * 24 * 3600_000,
  NO_SHOWS_TO_SUSPEND: 2,
  SUSPENSION_MS: 7 * 24 * 3600_000,
  /** Days a subscription can be overdue before the profile leaves search and open orders. */
  OVERDUE_GRACE_DAYS: 5,
  /** Warn the professional this many days before the free trial ends. */
  TRIAL_WARNING_DAYS: 7,
  /** Photo limits. */
  MAX_ORDER_PHOTOS: 6,
  MAX_PORTFOLIO_PHOTOS: 10,
  /** Max new-order pushes per professional per hour. */
  MAX_NEW_ORDER_PUSHES_PER_HOUR: 10,
  /** Ranking weights (sum = 100). */
  RANKING_WEIGHTS: { distance: 30, rating: 30, responseSpeed: 20, opportunity: 20 } as const,
} as const;
