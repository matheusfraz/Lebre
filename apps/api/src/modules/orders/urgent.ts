import { ConflictException } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import type { Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';

/** An urgent order must start before `urgentUntil`. After that it is a normal order, even before the minute job clears the date. */
export function isUrgent(order: { urgentUntil: Date | null }): boolean {
  return !!order.urgentUntil && order.urgentUntil > new Date();
}

/** When an order without quotes reaches its first no-quote stage: everyone nearby is called sooner for an urgent one. */
export function firstNoQuoteStageAt(order: { urgentUntil: Date | null }): Date {
  return new Date(
    Date.now() + (isUrgent(order) ? BusinessRules.NO_QUOTE_FIRST_STAGE_URGENT_MS : BusinessRules.NO_QUOTE_STAGE_DELAYS_MS[0]),
  );
}

/** Until when the professional a direct order was sent to can answer it, counted from now. */
export function directDeadlineAt(order: { urgentUntil: Date | null }): Date {
  return new Date(Date.now() + (isUrgent(order) ? BusinessRules.URGENT_DIRECT_DEADLINE_MS : BusinessRules.DIRECT_ORDER_DEADLINE_MS));
}

/**
 * One urgent order at a time per client, until it is done, cancelled or its 24 h end. The client row is locked, so two
 * taps at once cannot create two.
 */
export async function assertNoOtherUrgent(tx: Tx, clientId: string): Promise<void> {
  await RowLocks.client(tx, clientId);
  const other = await tx.order.count({
    where: { clientId, urgentUntil: { gt: new Date() }, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
  });
  if (other) throw new ConflictException('Você já tem um pedido urgente. Envie este como normal ou cancele o outro.');
}
