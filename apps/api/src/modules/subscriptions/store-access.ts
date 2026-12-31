import type { SubscriptionStatus, StoreProduct, StorePurchaseStatus } from '../../generated/prisma/enums.js';
import { startOfBrasiliaDay } from '../../integrations/asaas/asaas-dates';

const DAY_MS = 86_400_000;
const THIRTY_DAYS_MS = 30 * DAY_MS;

/** With this much or less left of the 30 days, 30 more can be bought. They start when the first ones end. */
const BUY_AGAIN_DAYS = 7;

export interface PurchaseTimes {
  product: StoreProduct;
  status: StorePurchaseStatus;
  renews: boolean;
  expiresAt: Date | null;
  overdueSince: Date | null;
}

/** Midnight in Brasília at the end of a moment's day; one already at midnight stays. */
export function endOfBrasiliaDay(date: Date): Date {
  const start = startOfBrasiliaDay(date);
  return start.getTime() === date.getTime() ? start : startOfBrasiliaDay(new Date(start.getTime() + DAY_MS + DAY_MS / 2));
}

/** 30 days bought at `paidAt`: from then, or from the end of the time already paid, to the end of the last day. */
export function thirtyDaysFrom(paidAt: Date, others: PurchaseTimes[]): { startsAt: Date; expiresAt: Date } {
  const paid = others.filter((p) => p.status === 'PAID' && p.expiresAt).map((p) => p.expiresAt!.getTime());
  const startsAt = new Date(Math.max(paidAt.getTime(), ...paid));
  return { startsAt, expiresAt: endOfBrasiliaDay(new Date(startsAt.getTime() + THIRTY_DAYS_MS)) };
}

/**
 * What the subscription row says while the stores charge it, from all the purchases of the professional. Null when
 * nothing was ever paid there: the row stays as it is.
 *
 * Paid time always has an end (`accessUntil`), so a notice from the store that never arrives cannot leave someone working
 * for free. A month that renews gets one more day, for the store to charge it and tell.
 */
export function storeAccess(purchases: PurchaseTimes[], trialEndsAt: Date, now = new Date()) {
  const paid = purchases.filter((p) => p.expiresAt);
  if (!paid.length) return null;
  const endOf = (p: PurchaseTimes) => endOfBrasiliaDay(p.renews ? new Date(p.expiresAt!.getTime() + DAY_MS) : p.expiresAt!);
  const running = paid.filter((p) => p.status === 'PAID' && endOf(p) > now);
  const renewing = running.find((p) => p.renews);
  const base = { overdueSince: null, nextChargeAt: null, accessUntil: null };
  if (running.length) {
    return {
      ...base,
      status: 'PREPAID' as const,
      accessUntil: new Date(Math.max(...running.map((p) => endOf(p).getTime()))),
      nextChargeAt: renewing?.expiresAt ?? null,
    };
  }
  const late = paid.find((p) => p.status === 'OVERDUE');
  if (late) return { ...base, status: 'OVERDUE' as const, overdueSince: late.overdueSince ?? now };
  if (trialEndsAt > now) return { ...base, status: 'TRIAL' as const };
  return { ...base, status: 'CANCELLED' as const };
}

/** Day from which 30 more days can be bought, while the days paid are too many for it. Null otherwise. */
export function buyAgainAt(
  s: { status: SubscriptionStatus; accessUntil: Date | null },
  purchases: PurchaseTimes[],
  now = new Date(),
): Date | null {
  if ((s.status !== 'PREPAID' && s.status !== 'CANCELLED') || !s.accessUntil || purchases.some((p) => p.status === 'PAID' && p.renews))
    return null;
  const day = new Date(s.accessUntil.getTime() - BUY_AGAIN_DAYS * DAY_MS);
  return day > now ? day : null;
}

/** Which of the two options can be bought now. Never one that would charge twice for the same days. */
export function canBuyNow(
  s: { status: SubscriptionStatus; asaasSubscriptionId: string | null; accessUntil: Date | null },
  purchases: PurchaseTimes[],
  now = new Date(),
): Record<StoreProduct, boolean> {
  const none = { MONTHLY: false, THIRTY_DAYS: false };
  if (s.asaasSubscriptionId) return none;
  // Waiting for a Pix, renewing by itself, or being charged again by the store.
  if (purchases.some((p) => p.status === 'PENDING' || p.status === 'OVERDUE' || (p.status === 'PAID' && p.renews))) return none;
  const paidLeft = (s.status === 'PREPAID' || s.status === 'CANCELLED') && s.accessUntil ? s.accessUntil.getTime() - now.getTime() : 0;
  if (paidLeft > BUY_AGAIN_DAYS * DAY_MS) return none;
  // The month would start, and be charged, right away: only once the days paid are over.
  return { MONTHLY: paidLeft <= 0, THIRTY_DAYS: true };
}
