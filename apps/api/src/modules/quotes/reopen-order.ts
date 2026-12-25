import { BusinessRules } from '../../config/business-rules';
import type { Tx } from '../../database/prisma.service';

const ACTIVE_QUOTE = ['SENT', 'PAUSED'] as const;

/**
 * Call after a quote stops being active (rejected, withdrawn, account deleted, block), with the order row locked.
 * When it was the last active one, an open order goes back to OPEN and its no-quote stages count again from now, so it
 * cannot wait forever. A direct order had only that professional, who cannot quote it again: it stops waiting, and the
 * client opens it to everyone or cancels it, as after a refusal.
 */
export async function reopenIfNoQuotes(tx: Tx, orderId: string): Promise<void> {
  const active = await tx.quote.count({ where: { orderId, status: { in: [...ACTIVE_QUOTE] } } });
  if (active > 0) return;
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { type: true, status: true, noQuoteStage: true } });
  if (order.status !== 'NEGOTIATING') return;
  await tx.order.update({
    where: { id: orderId },
    data: order.type === 'DIRECT' ? { status: 'EXPIRED' } : { status: 'OPEN', nextStageAt: nextNoQuoteStageAt(order.noQuoteStage) },
  });
}

/** When an order that went through `stage` no-quote stages reaches the next one, counted from now. */
export function nextNoQuoteStageAt(stage: number): Date {
  const delays = BusinessRules.NO_QUOTE_STAGE_DELAYS_MS;
  return new Date(Date.now() + delays[Math.min(stage, delays.length - 1)]);
}
