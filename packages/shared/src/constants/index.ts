/** Business numbers the app shows to people. The API enforces them (apps/api/src/config/business-rules.ts). */
export const MAX_QUOTES_PER_ORDER = 5;
/** Days and hours a professional can offer in one quote, for the client to pick one. */
export const MAX_STARTS_PER_QUOTE = 5;
export const BOOKING_CAP = { STANDARD: 3, PLUS: 6 } as const;
export const DIRECT_ORDER_DEADLINE_HOURS = 4;
/** Days a client can choose from for the service to start, besides "o mais cedo possível". */
export const START_WITHIN_DAYS = [3, 7, 30] as const;
/** This late without the client's code, the client can cancel and it weighs on the professional. Same as LATE_TOLERANCE_MS in the API. */
export const LATE_TOLERANCE_MINUTES = 30;
export const MAX_ORDER_PHOTOS = 6;
/** Where people write to for help. Same as SUPPORT_EMAIL in apps/api/src/modules/legal/legal-documents.ts. */
export const SUPPORT_EMAIL = 'lebre.support@gmail.com';
/** Optional images in a report (prints of a chat, photos of the service). */
export const MAX_REPORT_PHOTOS = 3;
/** Photos of finished work on the profile of a professional, and how long the caption of each can be. */
export const MAX_WORK_PHOTOS = 4;
export const WORK_PHOTO_CAPTION_MAX = 60;
export const MAX_CATEGORIES_PER_PROFESSIONAL = 3;
export const SUBSCRIPTION_PRICE_STANDARD = 25;
/**
 * Every professional is free up to this day (Brasília), as the terms say; the first charge is on the next
 * day. Same date as FREE_UNTIL in apps/api/src/config/business-rules.ts.
 */
export const FREE_UNTIL = '2027-03-31';
/** FREE_UNTIL as people read it ("31/03/2027"). */
export const FREE_UNTIL_LABEL = FREE_UNTIL.split('-').reverse().join('/');
/** Days to review the other side after a service is completed. */
export const REVIEW_WINDOW_DAYS = 7;
/** A client's average shows only after this many different professionals rated them; before that, "Novo no Lebre". */
export const CLIENT_RATING_MIN_REVIEWS = 3;
/**
 * Whether a professional confirms their phone by SMS before verifying their documents ("Confirmar celular").
 * Off for now (SMS cost). Same switch as PHONE_SMS_VERIFICATION in apps/api/src/config/business-rules.ts.
 */
export const PHONE_SMS_VERIFICATION: boolean = false;

/** A professional must be this old (birth date typed on the verification). Same as BusinessRules.MIN_PROFESSIONAL_AGE in the API. */
export const MIN_PROFESSIONAL_AGE = 18;
