/** Business numbers the app shows to people. The API enforces them (apps/api/src/config/business-rules.ts). */
export const MAX_QUOTES_PER_ORDER = 5;
export const BOOKING_CAP = { STANDARD: 3, PLUS: 6 } as const;
export const DIRECT_ORDER_DEADLINE_HOURS = 4;
export const MAX_ORDER_PHOTOS = 6;
export const MAX_CATEGORIES_PER_PROFESSIONAL = 3;
export const SUBSCRIPTION_PRICE_STANDARD = 25;
/**
 * Every professional is free up to this day (Brasília), as the terms say; the first charge is on the next
 * day. Same date as FREE_UNTIL in apps/api/src/config/business-rules.ts.
 */
export const FREE_UNTIL = '2027-03-31';
/** FREE_UNTIL as people read it ("31/03/2027"). */
export const FREE_UNTIL_LABEL = FREE_UNTIL.split('-').reverse().join('/');
/** Days to review the other side after a job; reviews stay hidden until both review or this ends. */
export const REVIEW_WINDOW_DAYS = 7;
/** A client's average shows only from this many ratings; before that, "Novo no Lebre". */
export const CLIENT_RATING_MIN_REVIEWS = 3;
/**
 * Whether a professional confirms their phone by SMS before verifying their documents ("Confirmar celular").
 * Off for now (SMS cost). Same switch as PHONE_SMS_VERIFICATION in apps/api/src/config/business-rules.ts.
 */
export const PHONE_SMS_VERIFICATION: boolean = false;
/**
 * Cities Lebre serves. A professional serves exactly one; clients see the professionals of the city of
 * the address they picked. Same list as SERVICE_AREAS in apps/api/src/config/business-rules.ts.
 */
export const SERVICE_CITIES = ['Leopoldina', 'Juiz de Fora'] as const;
export type ServiceCity = (typeof SERVICE_CITIES)[number];

/** A professional must be this old (birth date typed on the verification). Same as BusinessRules.MIN_PROFESSIONAL_AGE in the API. */
export const MIN_PROFESSIONAL_AGE = 18;
