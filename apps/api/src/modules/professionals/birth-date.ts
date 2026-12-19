/** A typed birth date (YYYY-MM-DD) as a date at midnight UTC, or null when the day does not exist (2001-02-30). */
export function parseBirthDate(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? date : null;
}

/** Today's date in Brasília (UTC-3, no daylight saving time since 2019). */
function todayInBrasilia(now: Date): { year: number; month: number; day: number } {
  const local = new Date(now.getTime() - 3 * 3600_000);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1, day: local.getUTCDate() };
}

/** Full years of age on today's date in Brasília. */
export function ageOn(birth: Date, now = new Date()): number {
  const today = todayInBrasilia(now);
  const hadBirthday = today.month > birth.getUTCMonth() + 1 || (today.month === birth.getUTCMonth() + 1 && today.day >= birth.getUTCDate());
  return today.year - birth.getUTCFullYear() - (hadBirthday ? 0 : 1);
}
