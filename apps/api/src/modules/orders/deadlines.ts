import { BusinessRules } from '../../config/business-rules';

/** Until when the professional a direct order was sent to can answer it, counted from now. */
export function directDeadlineAt(): Date {
  return new Date(Date.now() + BusinessRules.DIRECT_ORDER_DEADLINE_MS);
}

/** When an order that went through `stage` no-quote stages (0: none yet) reaches the next one, counted from now. */
export function nextNoQuoteStageAt(stage: number): Date {
  const delays = BusinessRules.NO_QUOTE_STAGE_DELAYS_MS;
  return new Date(Date.now() + delays[Math.min(stage, delays.length - 1)]);
}
