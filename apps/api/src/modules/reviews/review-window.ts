import { BusinessRules } from '../../config/business-rules';
import type { Booking } from '../../generated/prisma/client.js';

/** Reviews everyone sees. The professional's waits (null) while the client has not answered that the service is finished. */
export const visibleReview = () => ({ revealAt: { lte: new Date() } });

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
