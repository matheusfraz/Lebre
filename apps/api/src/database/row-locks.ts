import type { Tx } from './prisma.service';

/**
 * Row locks (`SELECT ... FOR UPDATE`) used to serialize actions on the same row inside a transaction.
 * The lock is held until the transaction ends. Always lock in this order when a transaction needs
 * more than one: order, then professional profile, then booking (avoids deadlocks).
 * The professional is locked with `NO KEY`: rows that only point at them (an order shown to them) can still be inserted
 * meanwhile, so two services that reopen at once, each ringing the other's professional, do not wait for each other.
 */
export const RowLocks = {
  order: (tx: Tx, orderId: string) => tx.$executeRaw`SELECT 1 FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`,
  professional: (tx: Tx, userId: string) =>
    tx.$executeRaw`SELECT 1 FROM professional_profiles WHERE user_id = ${userId}::uuid FOR NO KEY UPDATE`,
  booking: (tx: Tx, bookingId: string) => tx.$executeRaw`SELECT 1 FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`,
  /** A client's direct orders, and a person's feedbacks, are created one at a time. Taken first; lets other rows that point at the user be inserted meanwhile. */
  client: (tx: Tx, userId: string) => tx.$executeRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`,
  /** A user's addresses (which one is the default) change one request at a time. */
  userAddresses: (tx: Tx, userId: string) => tx.$executeRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR UPDATE`,
  /** A report gets additions one at a time, and none once the admin closed it. */
  report: (tx: Tx, reportId: string) => tx.$executeRaw`SELECT 1 FROM reports WHERE id = ${reportId}::uuid FOR UPDATE`,
  /** Charges of one subscription are applied one at a time. Taken after the webhook event. */
  subscription: (tx: Tx, id: string) => tx.$executeRaw`SELECT 1 FROM subscriptions WHERE id = ${id}::uuid FOR UPDATE`,
  webhookEvent: (tx: Tx, eventId: string) => tx.$executeRaw`SELECT 1 FROM webhook_events WHERE id = ${eventId} FOR UPDATE`,
};
