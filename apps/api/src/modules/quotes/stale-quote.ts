import { Prisma } from '../../generated/prisma/client.js';

/**
 * A quote left over from before its order was reopened (renewed, or open again after a cancelled or missed
 * service): rejected or withdrawn before the order's current first wave. It no longer counts as the
 * professional's quote, so they can quote again. An accepted quote never goes stale: whoever had the service
 * does not quote the reopened order. One whose proposed start passed without an answer (EXPIRED) always gives way to
 * another time.
 */
export function isStaleQuote(quote: { status: string; createdAt: Date }, order: { waveStartedAt: Date }): boolean {
  if (quote.status === 'EXPIRED') return true;
  return (quote.status === 'REJECTED' || quote.status === 'WITHDRAWN') && quote.createdAt < order.waveStartedAt;
}

/** Same rule in SQL: this professional has a quote on the order (aliased as `o`) that still counts, so they cannot send another. */
export const hasCurrentQuoteSql = (professionalId: Prisma.Sql) => Prisma.sql`EXISTS (
  SELECT 1 FROM quotes q WHERE q.order_id = o.id AND q.professional_id = ${professionalId}
    AND (q.status IN ('SENT', 'PAUSED', 'ACCEPTED') OR (q.status <> 'EXPIRED' AND q.created_at >= o.wave_started_at))
)`;
