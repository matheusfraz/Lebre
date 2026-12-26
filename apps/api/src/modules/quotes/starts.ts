import { Prisma, type QuoteStatus } from '../../generated/prisma/client.js';
import type { Tx } from '../../database/prisma.service';
import { TAKES_SLOT } from '../professionals/capacity.service';

/**
 * The days and hours of a quote. One can be picked while it is still ahead and the professional has no service booked at
 * that same hour. Nothing is stored about it: if that service is cancelled, the hour can be picked again.
 */

const isActive = (status: QuoteStatus) => status === 'SENT' || status === 'PAUSED';

/** The professional's services booked for one of these moments. */
export function servicesAt(tx: Tx, professionalId: string, starts: Date[]) {
  return tx.booking.findMany({
    where: { professionalId, scheduledStart: { in: starts }, ...TAKES_SLOT },
    select: { scheduledStart: true },
    orderBy: { scheduledStart: 'asc' },
  });
}

interface StoredQuote {
  professionalId: string;
  status: QuoteStatus;
  starts: { start: Date }[];
  booking: { scheduledStart: Date } | null;
}

/**
 * Each quote with its `starts` in order: the ones the client can pick while it waits for an answer, the one picked after
 * it was accepted, and every one it offered when it ended another way.
 */
export async function withOpenStarts<Q extends StoredQuote>(tx: Tx, quotes: Q[]): Promise<(Omit<Q, 'starts'> & { starts: Date[] })[]> {
  const now = new Date();
  const waiting = quotes.filter((q) => isActive(q.status));
  const booked = waiting.length
    ? await tx.booking.findMany({
        where: { professionalId: { in: [...new Set(waiting.map((q) => q.professionalId))] }, scheduledStart: { gt: now }, ...TAKES_SLOT },
        select: { professionalId: true, scheduledStart: true },
      })
    : [];
  const taken = new Set(booked.map((b) => `${b.professionalId} ${b.scheduledStart.getTime()}`));
  return quotes.map((q) => {
    const offered = q.starts.map((s) => s.start).sort((a, b) => a.getTime() - b.getTime());
    const open = () => offered.filter((start) => start > now && !taken.has(`${q.professionalId} ${start.getTime()}`));
    return { ...q, starts: isActive(q.status) ? open() : q.status === 'ACCEPTED' && q.booking ? [q.booking.scheduledStart] : offered };
  });
}

/** Active quotes with no day and hour left to pick, of one order or of all of them. Same rule as above. */
export function quotesWithoutStarts(tx: Tx, orderId?: string) {
  return tx.$queryRaw<{ id: string; order_id: string; professional_id: string; status: QuoteStatus }[]>`
    SELECT q.id, q.order_id, q.professional_id, q.status::text AS status
    FROM quotes q
    WHERE q.status IN ('SENT', 'PAUSED')
      AND ${orderId ? Prisma.sql`q.order_id = ${orderId}::uuid` : Prisma.sql`TRUE`}
      AND NOT EXISTS (
        SELECT 1 FROM quote_starts s
        WHERE s.quote_id = q.id AND s.start > (now() AT TIME ZONE 'UTC')
          AND NOT EXISTS (
            SELECT 1 FROM bookings b
            WHERE b.professional_id = q.professional_id AND b.scheduled_start = s.start
              AND b.status = 'SCHEDULED' AND b.completed_by_pro_at IS NULL AND b.not_done_at IS NULL
          )
      )
  `;
}
