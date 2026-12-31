import { BusinessRules } from '../../config/business-rules';
import type { SubscriptionStatus } from '../../generated/prisma/enums.js';
import { startOfBrasiliaDay } from '../../integrations/asaas/asaas-dates';
import { daysUntil } from './pix-window';

const DAY_MS = 86_400_000;

export interface BillingState {
  status: SubscriptionStatus;
  trialEndsAt: Date;
  nextChargeAt: Date | null;
  overdueSince: Date | null;
  accessUntil: Date | null;
  asaasSubscriptionId: string | null;
  chargeOnHold: boolean;
}

/**
 * Where a professional stands when they choose how to pay (first time, changing between card and Pix, or back
 * after a pause):
 * - `free`: free period running until `until`;
 * - `paid`: a month already paid until `until`;
 * - `late`: nothing paid, but within the grace days counted from `since`. They go on counting from there, so
 *   changing the way to pay never gives new ones;
 * - `none`: no time left.
 * The first charge of the new choice is on `until`, or today for the last two.
 */
export type BillingPeriod = { kind: 'free' | 'paid'; until: Date } | { kind: 'late'; since: Date } | { kind: 'none' };

export function billingPeriodOf(s: BillingState, now = new Date()): BillingPeriod {
  if (s.status === 'TRIAL' && s.trialEndsAt > now) return { kind: 'free', until: s.trialEndsAt };
  if ((s.status === 'CANCELLED' || s.status === 'PREPAID') && s.accessUntil && s.accessUntil > now)
    return { kind: 'paid', until: s.accessUntil };
  if (s.status === 'ACTIVE' && s.nextChargeAt && daysUntil(s.nextChargeAt, now) > 0) return { kind: 'paid', until: s.nextChargeAt };

  const since =
    s.status === 'OVERDUE'
      ? s.overdueSince
      : s.status === 'ACTIVE'
        ? s.nextChargeAt
        : s.status === 'TRIAL' && s.asaasSubscriptionId && !s.chargeOnHold
          ? s.trialEndsAt
          : null;
  const graceMs = BusinessRules.OVERDUE_GRACE_DAYS * DAY_MS;
  return since && since.getTime() > now.getTime() - graceMs ? { kind: 'late', since } : { kind: 'none' };
}

export const firstChargeOf = (period: BillingPeriod, now = new Date()): Date => ('until' in period ? period.until : now);

/**
 * Until when a month already paid lasts after cancelling: the whole last day before the next charge would be made.
 * Paid on 01/01, it works until 31/01 23:59 and stops at 00:00 of 01/02.
 */
export const accessEndOf = (nextCharge: Date): Date => startOfBrasiliaDay(nextCharge);

/** The row without its Asaas subscription, keeping the time that is already theirs. */
export function endedState(period: BillingPeriod) {
  const cleared = {
    asaasSubscriptionId: null,
    billingMethod: null,
    chargeOnHold: false,
    nextChargeAt: null,
    cardBrand: null,
    cardLast4: null,
    overdueSince: null,
    accessUntil: null,
  };
  switch (period.kind) {
    case 'free':
      return { ...cleared, status: 'TRIAL' as const };
    case 'paid':
      return { ...cleared, status: 'CANCELLED' as const, accessUntil: accessEndOf(period.until) };
    case 'late':
      return { ...cleared, status: 'OVERDUE' as const, overdueSince: period.since };
    case 'none':
      return { ...cleared, status: 'CANCELLED' as const };
  }
}

/**
 * The status right after choosing how to pay. A card is checked and charged by Asaas on the spot; a Pix gives
 * nothing until the money arrives.
 */
export function startedState(method: 'CARD' | 'PIX', period: BillingPeriod) {
  const base = { overdueSince: null, accessUntil: null };
  if (period.kind === 'free') return { ...base, status: 'TRIAL' as const };
  if (method === 'CARD' || period.kind === 'paid') return { ...base, status: 'ACTIVE' as const };
  if (period.kind === 'late') return { ...base, status: 'OVERDUE' as const, overdueSince: period.since };
  return { ...base, status: 'AWAITING_PAYMENT' as const };
}

/**
 * The status of a card registered before the identity is verified: nothing is charged, and the time already theirs
 * goes on to its last day. It stays TRIAL after that too, until the approval (`releasedState`).
 */
export function heldState(period: BillingPeriod) {
  return {
    status: 'TRIAL' as const,
    overdueSince: null,
    accessUntil: null,
    // Paid days (by Pix, before being verified) count as the free ones: the first card charge comes after them.
    ...(period.kind === 'paid' ? { trialEndsAt: period.until } : {}),
  };
}

/** The far day the first charge waits on in Asaas while the identity is not verified. */
export const holdDateFrom = (day: Date): Date => new Date(day.getTime() + BusinessRules.CHARGE_HOLD_DAYS * DAY_MS);

/**
 * When the card that was waiting is first charged, once verified: the day the free period ends or, when it is over
 * (or ends today), tomorrow. Never today: the time Asaas charges the cards of the day may have passed.
 */
export function releasedCharge(trialEndsAt: Date, now = new Date()): Date {
  return daysUntil(trialEndsAt, now) >= 1 ? trialEndsAt : new Date(now.getTime() + DAY_MS);
}
