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
