/** Mirrors the enums in apps/api/prisma/schema.prisma. */

export const OrderType = { OPEN: 'OPEN', DIRECT: 'DIRECT' } as const;
export type OrderType = (typeof OrderType)[keyof typeof OrderType];

export const OrderStatus = {
  OPEN: 'OPEN',
  NEGOTIATING: 'NEGOTIATING',
  CLOSED: 'CLOSED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const Urgency = { WITHIN_24H: 'WITHIN_24H', WITHIN_7D: 'WITHIN_7D', WITHIN_30D: 'WITHIN_30D' } as const;
export type Urgency = (typeof Urgency)[keyof typeof Urgency];

export const QuoteStatus = {
  SENT: 'SENT',
  PAUSED: 'PAUSED',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  WITHDRAWN: 'WITHDRAWN',
} as const;
export type QuoteStatus = (typeof QuoteStatus)[keyof typeof QuoteStatus];

export const BookingStatus = {
  SCHEDULED: 'SCHEDULED',
  IN_PROGRESS: 'IN_PROGRESS',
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
} as const;
export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

/** How the professional pays the subscription. */
export const BillingMethod = { CARD: 'CARD', PIX: 'PIX' } as const;
export type BillingMethod = (typeof BillingMethod)[keyof typeof BillingMethod];

export type Role = 'client' | 'professional' | 'admin';
