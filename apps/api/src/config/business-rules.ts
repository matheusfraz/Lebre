/**
 * Numbers that define how Lebre works. Kept in one place so a rule change is a one-line edit.
 * They can move to packages/shared once the mobile app needs them too.
 */
export const BusinessRules = {
  /** Maximum active quotes per open order. */
  MAX_QUOTES_PER_ORDER: 5,
  /** Days and hours a professional can offer in one quote. Same in packages/shared. */
  MAX_STARTS_PER_QUOTE: 5,
  /** Simultaneous bookings per professional, by plan. */
  BOOKING_CAP: { STANDARD: 3, PLUS: 6 } as const,
  /** Professionals who see an open order in the first wave. */
  FIRST_WAVE_SIZE: 8,
  /** Time before an open order with fewer than 5 quotes is shown to every eligible professional. */
  SECOND_WAVE_AFTER_MS: 2 * 60 * 60 * 1000,
  /** Time a professional has to answer a direct order before it becomes an open order. */
  DIRECT_ORDER_DEADLINE_MS: 4 * 60 * 60 * 1000,
  /** Days a client can choose from for the service to start, besides "as soon as possible". Same in packages/shared. */
  START_WITHIN_DAYS: [3, 7, 30] as readonly number[],
  /** No-quote escalation: delay before each stage (stage 1, 2 and 3). */
  NO_QUOTE_STAGE_DELAYS_MS: [2 * 3600_000, 22 * 3600_000, 48 * 3600_000] as const,
  /** Suggestions created for the admin queue in no-quote stage 2. */
  NO_QUOTE_SUGGESTIONS: 3,
  /** The professional finished a service: time the client has to disagree before it is completed by itself. */
  CLIENT_ANSWER_MS: 3 * 24 * 3600_000,
  /** Nobody says a service under way is finished: it is completed by itself this long after it started. */
  CLOSE_SERVICE_AFTER_MS: 30 * 24 * 3600_000,
  /**
   * The professional did not type the code this long after the booked time: from then on the client cancels without it
   * weighing on them. Keep in step with LATE_TOLERANCE_MINUTES in packages/shared.
   */
  LATE_TOLERANCE_MS: 30 * 60_000,
  /** Wrong codes in a row before a pause, and how long it lasts. */
  START_CODE_TRIES: 5,
  START_CODE_PAUSE_MS: 15 * 60_000,
  /** Hour (Brasília) of the last reminder on a booked day without the code. */
  LAST_CODE_REMINDER_HOUR: 20,
  /** "96% dos serviços cumpridos" shows only from this many services. */
  KEPT_PERCENT_MIN_SERVICES: 5,
  /** Days to review the other side after a service is completed. */
  REVIEW_WINDOW_MS: 7 * 24 * 3600_000,
  /** A client's average shows to professionals only after this many different professionals rated them; before that, "Novo no Lebre". */
  CLIENT_RATING_MIN_REVIEWS: 3,
  /** Days a subscription can be overdue before the profile leaves search and open orders. */
  OVERDUE_GRACE_DAYS: 5,
  /** Days before the due date when the month's Pix code shows up in the app, with a push. */
  PIX_CODE_DAYS_BEFORE: 5,
  /**
   * Every professional uses Lebre for free up to this day (Brasília), as the terms of use say. The first
   * charge of the subscription is on the next day. A professional who signs up after it has no free period.
   * Keep in step with FREE_UNTIL in packages/shared.
   */
  FREE_UNTIL: '2027-03-31',
  /**
   * Days before the free period ends when the professional is warned. Without a card, on each of them (after the
   * last day the professional is paused); with a card, only on FIRST_CHARGE_WARNING_DAY, about the first charge.
   */
  TRIAL_WARNING_DAYS: [30, 7, 1] as readonly number[],
  FIRST_CHARGE_WARNING_DAY: 7,
  /**
   * A card registered before the identity is verified is not charged until it is. In Asaas its first charge sits this
   * many days ahead, and is pushed ahead again when fewer than CHARGE_HOLD_RENEW_DAYS are left. If moving it ever
   * fails, the mistake is charging late, never charging someone who cannot work.
   */
  CHARGE_HOLD_DAYS: 180,
  CHARGE_HOLD_RENEW_DAYS: 30,
  /** Who cancelled is told this many days before the last day of the month already paid. */
  ACCESS_END_WARNING_DAYS: 3,
  /** Days counted in "pedidos novos na sua cidade", shown to a professional without a subscription. */
  MISSED_ORDERS_WINDOW_DAYS: 7,
  /** The list of notifications in the app goes back this far, up to this many. */
  NOTIFICATIONS_WINDOW_DAYS: 30,
  NOTIFICATIONS_LISTED: 50,
  /** A professional must be this old (birth date typed on the verification). */
  MIN_PROFESSIONAL_AGE: 18,
  /**
   * Whether a professional must confirm their phone by SMS before sending the verification documents.
   * Off for now because of the SMS cost: verification is the document + selfie, reviewed by hand in the
   * admin panel. To turn it back on, set it to true here and PHONE_SMS_VERIFICATION in packages/shared
   * (the app shows "Confirmar celular" again), and set up an SMS provider in Supabase Auth.
   */
  PHONE_SMS_VERIFICATION: false as boolean,
  /** Categories a professional can serve: a specialist, not someone in every order. */
  MAX_CATEGORIES_PER_PROFESSIONAL: 3,
  /** Photo limits. */
  MAX_ORDER_PHOTOS: 6,
  /** Photos of finished work on a professional's profile, and the letters of each caption. The app has the same in packages/shared. */
  MAX_WORK_PHOTOS: 4,
  WORK_PHOTO_CAPTION_MAX: 60,
  MAX_REPORT_PHOTOS: 3,
  /** Max new-order pushes per professional per hour. */
  MAX_NEW_ORDER_PUSHES_PER_HOUR: 10,
  /**
   * Response time a direct order left without an answer counts as in the ranking (the slowest answer
   * the score still tells apart). Refusing with a reason counts as a normal answer instead. Never touches stars.
   */
  MISSED_DIRECT_DEADLINE_MINUTES: 240,
  /**
   * Ranking weights (sum = 100). Professionals serve a whole city, so distance is no longer part of it:
   * its former 30 points were shared among the other three.
   */
  RANKING_WEIGHTS: { rating: 40, responseSpeed: 30, opportunity: 30 } as const,
  /**
   * Adjusted rating of the ranking: everyone starts as if `reviews` people had already given them `stars` stars, so
   * one review does not decide a position. Only orders the lists: the app shows the real average (`shown-rating.ts`).
   */
  RANKING_STARTING_RATING: { stars: 4, reviews: 5 } as const,
  /** Cities returned by one search for the city a professional serves (`GET /cities`). */
  CITY_SEARCH_LIMIT: 20,
  /**
   * An address keeps the point the phone found only within this distance of its city's center; farther,
   * the phone's geocoder picked another town, and the center is saved instead.
   */
  ADDRESS_POINT_MAX_KM: 30,
  /** Feedback about the app: one per person in this time. */
  FEEDBACK_EVERY_MS: 24 * 3600_000,
  /**
   * Request limits per user (or per IP when signed out), per API instance.
   * DEFAULT applies to every route; the others are added on top for specific routes.
   */
  RATE_LIMITS: {
    DEFAULT: { limit: 120, windowMs: 60_000 },
    SEARCH: { limit: 30, windowMs: 60_000 },
    // Search by name runs as the client types (the app waits for a pause), so it allows more.
    NAME_SEARCH: { limit: 60, windowMs: 60_000 },
    SEND_MESSAGE: { limit: 30, windowMs: 60_000 },
    START_CONVERSATION: { limit: 20, windowMs: 3_600_000 },
    CREATE_ORDER: { limit: 10, windowMs: 3_600_000 },
    CREATE_QUOTE: { limit: 30, windowMs: 3_600_000 },
    UPLOAD_URL: { limit: 30, windowMs: 600_000 },
    VERIFICATION: { limit: 5, windowMs: 3_600_000 },
    // The verification screen checks the CPF as soon as it is typed; a guesser still gets few tries.
    CPF_CHECK: { limit: 20, windowMs: 3_600_000 },
    REVIEW: { limit: 20, windowMs: 3_600_000 },
    START_CODE: { limit: 30, windowMs: 3_600_000 },
    BILLING: { limit: 10, windowMs: 3_600_000 },
    // Each purchase the phone's store hands the app, restored ones too.
    STORE_PURCHASE: { limit: 30, windowMs: 3_600_000 },
    // The screen of the month's Pix code, opened again after going to the bank app and back.
    PIX_CODE: { limit: 30, windowMs: 600_000 },
    // Admin site: asking for the e-mail code, per IP (signed out).
    ADMIN_SIGN_IN_CODE: { limit: 5, windowMs: 900_000 },
    // Block, unblock and report from a profile menu.
    SAFETY: { limit: 30, windowMs: 3_600_000 },
    // Tries to send feedback about the app. How often one is accepted is FEEDBACK_EVERY_MS.
    FEEDBACK: { limit: 5, windowMs: 3_600_000 },
    SOCKET_HANDSHAKE: { limit: 20, windowMs: 60_000 },
    // The app tries the review PIN only after Supabase refused the e-mail code, so this counts wrong codes per IP.
    REVIEW_SIGN_IN: { limit: 20, windowMs: 3_600_000 },
    // The Apple authorization code is sent once per Apple sign-in.
    APPLE_TOKEN: { limit: 10, windowMs: 3_600_000 },
  },
  /** Wrong PINs for the App Store review account, from anywhere, before it stops signing in for the rest of the hour. */
  REVIEW_ACCOUNT_MAX_FAILURES_PER_HOUR: 10,
  /**
   * Search by name on the home screen: letters needed before it runs, and most results returned. Only verified
   * professionals with the subscription in good standing show up, as in the showcase (decided 19/12, replacing
   * "everyone at launch"); deleted accounts, suspended professionals and blocks (either way) never do.
   */
  NAME_SEARCH: { MIN_CHARS: 2, MAX_RESULTS: 20 } as const,
  /** How long the admin can suspend an account, in days. It ends at the end of the last one, in Brasília. */
  SUSPENSION_DAYS: [7, 15, 30] as const,
  /** Lifetime of signed download links for private files (seconds). The app asks again when it needs them. */
  DOWNLOAD_URL_TTL_SECONDS: 600,
  /** Lifetime of the admin links to verification documents and report images (seconds). */
  DOCUMENT_URL_TTL_SECONDS: 300,
  /** Asaas webhook events that keep failing are retried by the minute job up to this many times. */
  WEBHOOK_MAX_ATTEMPTS: 10,
} as const;
