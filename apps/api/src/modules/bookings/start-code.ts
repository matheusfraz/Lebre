import { randomInt } from 'node:crypto';
import { startOfBrasiliaDay } from '../../integrations/asaas/asaas-dates';
import { BusinessRules } from '../../config/business-rules';

const DAY_MS = 24 * 3600_000;

/** The 4 digits the client gives the professional on arrival. */
export const newStartCode = () => String(randomInt(10_000)).padStart(4, '0');

/** The booked day in Brasília: the code is worth from its first moment until `end`, when a service not started is over. */
export function bookedDay(scheduledStart: Date): { start: Date; end: Date } {
  const start = startOfBrasiliaDay(scheduledStart);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** The professional is late enough for the client to cancel without it weighing on them. */
export const isLate = (scheduledStart: Date) => scheduledStart.getTime() + BusinessRules.LATE_TOLERANCE_MS <= Date.now();
