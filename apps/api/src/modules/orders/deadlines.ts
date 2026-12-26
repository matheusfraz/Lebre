import { BusinessRules } from '../../config/business-rules';
import { startOfBrasiliaDay } from '../../integrations/asaas/asaas-dates';

const DAY_MS = 24 * 3600_000;

/** Until when the professional a direct order was sent to can answer it, counted from now. */
export function directDeadlineAt(): Date {
  return new Date(Date.now() + BusinessRules.DIRECT_ORDER_DEADLINE_MS);
}

/** When an order that went through `stage` no-quote stages (0: none yet) reaches the next one, counted from now. */
export function nextNoQuoteStageAt(stage: number): Date {
  const delays = BusinessRules.NO_QUOTE_STAGE_DELAYS_MS;
  return new Date(Date.now() + delays[Math.min(stage, delays.length - 1)]);
}

/**
 * The last moment the service can start when the client wants it within `days` days: the end of that day in Brasília,
 * counted from today. Null (no last day) when they want it as soon as possible.
 */
export function startByFor(days: number | null | undefined): Date | null {
  return days ? new Date(startOfBrasiliaDay(new Date()).getTime() + (days + 1) * DAY_MS - 1000) : null;
}
