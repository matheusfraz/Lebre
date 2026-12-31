/** Mirrors the enums in apps/api/prisma/schema.prisma. */

export const OrderType = { OPEN: 'OPEN', DIRECT: 'DIRECT' } as const;
export type OrderType = (typeof OrderType)[keyof typeof OrderType];

export const OrderStatus = {
  OPEN: 'OPEN',
  NEGOTIATING: 'NEGOTIATING',
  CLOSED: 'CLOSED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const QuoteStatus = {
  SENT: 'SENT',
  PAUSED: 'PAUSED',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  WITHDRAWN: 'WITHDRAWN',
  /** The proposed start passed without an answer: the professional can send another time. */
  EXPIRED: 'EXPIRED',
} as const;
export type QuoteStatus = (typeof QuoteStatus)[keyof typeof QuoteStatus];

export const BookingStatus = {
  SCHEDULED: 'SCHEDULED',
  COMPLETED: 'COMPLETED',
  NO_SHOW: 'NO_SHOW',
  CANCELLED: 'CANCELLED',
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];

export const ProfessionalStatus = { AVAILABLE: 'AVAILABLE', BUSY: 'BUSY', SUSPENDED: 'SUSPENDED' } as const;
export type ProfessionalStatus = (typeof ProfessionalStatus)[keyof typeof ProfessionalStatus];

export const Plan = { STANDARD: 'STANDARD', PLUS: 'PLUS' } as const;
export type Plan = (typeof Plan)[keyof typeof Plan];

export const SubscriptionStatus = {
  TRIAL: 'TRIAL',
  ACTIVE: 'ACTIVE',
  OVERDUE: 'OVERDUE',
  CANCELLED: 'CANCELLED',
  /** Pix chosen with no free or paid time left: paused until the first Pix is paid. */
  AWAITING_PAYMENT: 'AWAITING_PAYMENT',
  /** Paid in the App Store or Google Play, until `accessUntil`. */
  PREPAID: 'PREPAID',
} as const;
export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

/** How the professional pays the subscription. */
export const BillingMethod = { CARD: 'CARD', PIX: 'PIX' } as const;
export type BillingMethod = (typeof BillingMethod)[keyof typeof BillingMethod];

/** Where the subscription is bought: App Store or Google Play. */
export const Store = { APPLE: 'APPLE', GOOGLE: 'GOOGLE' } as const;
export type Store = (typeof Store)[keyof typeof Store];

/** Monthly, renewed by the store, or 30 days bought once. */
export const StoreProduct = { MONTHLY: 'MONTHLY', THIRTY_DAYS: 'THIRTY_DAYS' } as const;
export type StoreProduct = (typeof StoreProduct)[keyof typeof StoreProduct];

export type Role = 'client' | 'professional' | 'admin';
