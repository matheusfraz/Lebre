import { BusinessRules } from '../../config/business-rules';
import { Prisma, type Booking } from '../../generated/prisma/client.js';

/** Reviews everyone sees. The professional's waits (null) while the client has not answered that the service is finished. */
export const visibleReview = () => ({ revealAt: { lte: new Date() } });

/**
 * The same as raw SQL, for the `reveal_at` column given. By the API's clock, which wrote it: Postgres's now() is the start of
 * the transaction, before a review saved in it.
 */
export const visibleReviewSql = (revealAt: Prisma.Sql) => Prisma.sql`${revealAt} <= (${new Date()}::timestamptz AT TIME ZONE 'UTC')`;

/** While the professional waits for the client: when the service is completed by itself. */
export const answerUntil = (booking: Pick<Booking, 'status' | 'completedByProAt'>): Date | null =>
  booking.status === 'SCHEDULED' && booking.completedByProAt
    ? new Date(booking.completedByProAt.getTime() + BusinessRules.CLIENT_ANSWER_MS)
    : null;

/** Last moment to review: opens for both when the professional finishes the service, and ends 7 days after it is completed. */
export function reviewUntil(booking: Pick<Booking, 'status' | 'completedByProAt' | 'completedAt'>): Date | null {
  if (booking.status === 'COMPLETED' && booking.completedAt)
    return new Date(booking.completedAt.getTime() + BusinessRules.REVIEW_WINDOW_MS);
  return answerUntil(booking);
}
