import type {
  BookingStatus,
  OrderStatus,
  OrderType,
  Plan,
  ProfessionalStatus,
  QuoteStatus,
  Role,
  SubscriptionStatus,
  Urgency,
} from '../enums';

/** Response shapes of the Lebre API, as the app uses them. Dates arrive as ISO strings. */

export interface SessionUser {
  id: string;
  phone: string | null;
  email: string | null;
  roles: Role[];
  suspended: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
}

export interface Address {
  id: string;
  /** Optional classification ("Casa", "Trabalho"). The address itself is named by `text` (street and number). */
  label: string | null;
  text: string;
  neighborhood: string;
  city: string;
  zipCode: string | null;
  /** Apartment, block, reference point. */
  complement: string | null;
  latitude: number;
  longitude: number;
}

/** What a CEP tells about a place. Street and neighborhood are null for a CEP that covers a whole city. */
export interface CepAddress {
  zipCode: string;
  street: string | null;
  neighborhood: string | null;
  city: string;
  state: string;
}

export interface Me {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  photoUrl: string | null;
  /** `subscriptionActive`: trial running, paid, or within the grace days of a late payment. Unlocks the "Trabalho" tab. */
  professional: { status: ProfessionalStatus; plan: Plan; verifiedAt: string | null; subscriptionActive: boolean } | null;
}

export interface ProfessionalSearchResult {
  id: string;
  name: string | null;
  photoUrl: string | null;
  description: string | null;
  distanceKm: number;
  rating: number | null;
  ratingCount: number;
}

/** A professional the client saved with the heart. Same card as search, without distance. */
export type FavoriteProfessional = Omit<ProfessionalSearchResult, 'distanceKm'>;

export interface ReviewItem {
  stars: number;
  comment: string | null;
  createdAt: string;
  author: { name: string | null };
}

/** Reviews other people left about me, with the plain average of the stars. */
export interface MyReviews {
  average: number | null;
  count: number;
  reviews: ReviewItem[];
}

export interface ProfessionalProfile {
  userId: string;
  name: string | null;
  photoUrl: string | null;
  description: string | null;
  city: string;
  status: ProfessionalStatus;
  verifiedAt: string | null;
  createdAt: string;
  categories: { category: Pick<Category, 'id' | 'name' | 'slug'> }[];
  metrics: { adjustedRating: number; ratingCount: number } | null;
  reviews: ReviewItem[];
  completedBookings: number;
}

/** The professional a direct order was sent to. */
export interface OrderTarget {
  userId: string;
  user: { name: string | null };
}

export interface OrderSummary {
  id: string;
  type: OrderType;
  status: OrderStatus;
  description: string;
  urgency: Urgency;
  createdAt: string;
  expiresAt: string | null;
  /** Direct order the professional refused. */
  declinedAt?: string | null;
  category: { name: string; slug: string };
  targetProfessional: OrderTarget | null;
  _count: { quotes: number };
}

export interface AvailableOrder {
  id: string;
  type: OrderType;
  description: string;
  urgency: Urgency;
  created_at: string;
  expires_at: string | null;
  category: string;
  neighborhood: string;
  distanceKm: number;
  quote_count: number;
  /** Booked services this client cancelled before. */
  client_cancellations: number;
}

export interface OrderDetail {
  id: string;
  clientId: string;
  type: OrderType;
  status: OrderStatus;
  description: string;
  urgency: Urgency;
  createdAt: string;
  expiresAt: string | null;
  renewed: boolean;
  /** Why the client cancelled the order, when they said. */
  cancelReason?: string | null;
  cancelledAt?: string | null;
  /** Direct order: the professional refused it, and why. */
  declinedAt?: string | null;
  declineReason?: string | null;
  category: Category;
  targetProfessional: OrderTarget | null;
  photoUrls: string[];
  myQuote: { id: string; status: QuoteStatus } | null;
  /** For professionals: booked services this client cancelled before. Null for the client. */
  clientCancellations?: number | null;
  address: Partial<Pick<Address, 'text' | 'complement' | 'latitude' | 'longitude'>> & Pick<Address, 'neighborhood' | 'city'>;
}

export interface Quote {
  id: string;
  orderId: string;
  professionalId: string;
  amountCents: number;
  message: string | null;
  proposedStartDate: string;
  status: QuoteStatus;
  createdAt: string;
  professional: {
    userId: string;
    verifiedAt: string | null;
    user: { name: string | null; photoPath: string | null };
    metrics: { adjustedRating: number; ratingCount: number } | null;
  };
}

/** A quote I sent as a professional, with the order it answers. */
export interface MyQuote {
  id: string;
  orderId: string;
  amountCents: number;
  message: string | null;
  proposedStartDate: string;
  status: QuoteStatus;
  createdAt: string;
  order: {
    id: string;
    type: OrderType;
    status: OrderStatus;
    description: string;
    category: { name: string; slug: string };
    /** Only the name: no phone or full address before a booking. */
    client: { name: string | null };
  };
}

export interface BookingSummary {
  id: string;
  orderId: string;
  status: BookingStatus;
  scheduledStart: string;
  order: { description: string; category: { name: string } };
  quote: { amountCents: number };
}

export interface BookingDetail {
  id: string;
  orderId: string;
  clientId: string;
  professionalId: string;
  status: BookingStatus;
  scheduledStart: string;
  startedAt: string | null;
  completedByProAt: string | null;
  confirmedByClientAt: string | null;
  cancelledById?: string | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  /** When the client accepted the quote. */
  createdAt: string;
  order: { description: string; category: Category; address: Address };
  /** The accepted quote, as the professional sent it. */
  quote: { amountCents: number; message: string | null; proposedStartDate: string; createdAt: string };
  client: { id: string; name: string | null; phone: string | null };
  professional: { userId: string; user: { name: string | null; phone: string | null } };
  reviews: { authorId: string; stars: number }[];
  /** Chat between client and professional for this order. */
  conversationId: string | null;
}

/** One per (client, professional). `order` is the latest order between them, if any. */
export interface ConversationSummary {
  id: string;
  orderId: string | null;
  clientId: string;
  professionalId: string;
  lastMessageAt: string;
  order: { id: string; status: OrderStatus; category: { name: string } } | null;
  /** Order or service still running between the two. While set, the client cannot make another order. */
  activeDeal: { orderId: string; bookingId: string | null } | null;
  client: { name: string | null };
  professional: { user: { name: string | null } };
  messages: Message[];
  _count: { messages: number };
}

export type MessageEvent = 'QUOTE_SENT' | 'QUOTE_REJECTED' | 'QUOTE_WITHDRAWN' | 'ORDER_EXPIRED' | 'ORDER_DECLINED' | 'ORDER_CANCELLED' | 'BOOKING_CANCELLED';

export interface Message {
  id: string;
  conversationId: string;
  authorId: string;
  text: string | null;
  photoPath: string | null;
  photoUrl?: string | null;
  /** Set when the message is the card of an order made from (or sent to) this chat. */
  orderId: string | null;
  /** Set when the message is the card of a quote the client accepted. */
  bookingId: string | null;
  /** Set on a system note: a step of an order kept in the chat. The author is who did it. */
  event?: MessageEvent | null;
  readAt: string | null;
  createdAt: string;
}

export interface Subscription {
  id: string;
  plan: Plan;
  status: SubscriptionStatus;
  trialEndsAt: string;
  nextChargeAt: string | null;
  payments: { id: string; amountCents: number; status: string; paidAt: string | null }[];
}

export interface UploadUrl {
  path: string;
  uploadUrl: string;
}
