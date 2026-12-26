import type { BookingSummary } from '@lebre/shared';
import { sameDay } from '@/lib/format';

/** Who the schedule belongs to: the one who does the services or the one who ordered them. */
export type Side = 'professional' | 'client';

/** Still to be done or under way. Once the professional finishes, only the client still has something to do: answer. */
export const isOpen = (b: BookingSummary, side: Side) => b.status === 'SCHEDULED' && (side === 'client' || !b.completedByProAt);

/** Finished by the professional, whether or not the client has answered. */
const isDone = (b: BookingSummary) => b.status === 'COMPLETED' || (b.status === 'SCHEDULED' && !!b.completedByProAt);

const byStart = (a: BookingSummary, b: BookingSummary) => a.scheduledStart.localeCompare(b.scheduledStart);

/** The services of a day, soonest first. */
export const servicesOf = (bookings: BookingSummary[], day: Date) =>
  bookings.filter((b) => sameDay(new Date(b.scheduledStart), day)).sort(byStart);

/** What comes next: the one that waits for the client's answer, then the next one to happen. With none, the one under way. */
export function nextService(bookings: BookingSummary[], side: Side): BookingSummary | undefined {
  const open = bookings.filter((b) => isOpen(b, side)).sort(byStart);
  return open.find((b) => b.completedByProAt) ?? open.find((b) => !b.startedAt) ?? open[0];
}

/** What a day is marked with: something to do there, or all done. A cancelled or missed service leaves no mark. */
export const markOf = (services: BookingSummary[], side: Side) =>
  services.some((b) => isOpen(b, side)) ? 'open' : services.some(isDone) ? 'done' : undefined;

export const monthOf = (day: Date, plus = 0) => new Date(day.getFullYear(), day.getMonth() + plus, 1);

export function daysOf(month: Date): Date[] {
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1));
}

/** The day the schedule opens on: today when there is something to do, or else the day of the next service. */
export function firstDay(bookings: BookingSummary[], side: Side): Date {
  const today = new Date();
  const next = nextService(bookings, side);
  return next && markOf(servicesOf(bookings, today), side) !== 'open' ? new Date(next.scheduledStart) : today;
}

/** The months to go through: from the first service to the last one, and always the next month, as far as a quote can go. */
export function monthRange(bookings: BookingSummary[]): { first: Date; last: Date } {
  const times = bookings.map((b) => monthOf(new Date(b.scheduledStart)).getTime());
  const now = new Date();
  return {
    first: new Date(Math.min(monthOf(now).getTime(), ...times)),
    last: new Date(Math.max(monthOf(now, 1).getTime(), ...times)),
  };
}
