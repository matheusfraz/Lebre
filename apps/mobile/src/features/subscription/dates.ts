/**
 * Dates of the subscription as people read them, in Brasília time (UTC-3, no daylight saving time).
 * Done by hand instead of Intl time zones, which not every Android build ships.
 */

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const BRASILIA_OFFSET_MS = 3 * 3600_000;
const DAY_MS = 24 * 3600_000;

function brasilia(iso: string, plusDays = 0): Date {
  return new Date(new Date(iso).getTime() - BRASILIA_OFFSET_MS + plusDays * DAY_MS);
}

/** "01/04/2027". */
export function shortDate(iso: string, plusDays = 0): string {
  const d = brasilia(iso, plusDays);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

/** "31/01". */
export const dayMonth = (iso: string, plusDays = 0) => shortDate(iso, plusDays).slice(0, 5);

/** "31 de março de 2027". */
export function longDate(iso: string, plusDays = 0): string {
  const d = brasilia(iso, plusDays);
  return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

/** Midnight in Brasília at the start of that day: when a month already paid ends, given its next charge. */
export function startOfDay(iso: string): number {
  return Math.floor(brasilia(iso).getTime() / DAY_MS) * DAY_MS + BRASILIA_OFFSET_MS;
}

/** The subscription's `trialEndsAt` is midnight at the start of the first paid day: the last free day is the one before. */
export const lastFreeDay = (trialEndsAt: string) => longDate(trialEndsAt, -1);
