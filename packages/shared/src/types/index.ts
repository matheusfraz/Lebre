import type {
  BookingStatus,
  OrderStatus,
  OrderType,
  Plan,
  ProfessionalStatus,
  QuoteStatus,
  Role,
  SubscriptionStatus,
  BillingMethod,
  Store,
  StoreProduct,
} from '../enums';

/** Response shapes of the Lebre API, as the app uses them. Dates arrive as ISO strings. */

export interface SessionUser {
  id: string;
  phone: string | null;
  email: string | null;
  confirmedPhone: string | null;
  roles: Role[];
  suspended: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
}

/**
 * A city of Brazil, from the list of all of them (GET /cities). `id` is its IBGE code: professionals and
 * addresses are matched by it, so two cities with the same name in different states never mix.
 */
export interface City {
  id: number;
  name: string;
  /** State abbreviation ("MG"). */
  state: string;
}

export interface Address {
  id: string;
  /** Optional classification ("Casa", "Trabalho"). The address itself is named by `text` (street and number). */
  label: string | null;
  text: string;
  neighborhood: string;
  city: string;
  /** State abbreviation ("MG"), from the CEP. */
  state: string | null;
  /** The city in the list of cities (City.id): the home screen searches professionals by it. */
  cityId: number;
  zipCode: string | null;
  /** Apartment, block, reference point. */
  complement: string | null;
  latitude: number;
  longitude: number;
  /** The main address: its city is the one on the profile. Changed only in Perfil > Endereços, never by the home screen pick. */
  isDefault: boolean;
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
  /** When a professional confirmed the phone by SMS. Needed to send the verification documents while PHONE_SMS_VERIFICATION is on. */
  phoneVerifiedAt: string | null;
  /** The sign-in: a 6-digit code goes to it. */
  email: string | null;
  photoUrl: string | null;
  createdAt: string;
  /** Has a name, a phone and an address. Until then the app shows the sign-up steps after the e-mail code. */
  onboarded: boolean;
  /**
   * Documents whose current version this person has not accepted yet. Asked on the name and phone sign-up step,
   * and after a new version on a screen of its own, before anything else in the app.
   */
  pendingConsents: LegalDocument[];
  professional: MeProfessional | null;
  /** Suspended by the admin now. Null when not, and once it ended. */
  suspension: AccountSuspension | null;
  /** Warnings and suspensions not read yet, oldest first. Each shows until `POST /users/me/notices/:id/seen`. */
  notices: AccountNotice[];
}

export interface AccountSuspension {
  /** Written by the admin, for the person. */
  reason: string;
  /** The midnight after its last day, in Brasília. */
  endsAt: string;
}

export interface AccountNotice {
  id: string;
  kind: 'WARNING' | 'SUSPENSION';
  reason: string;
  /** Suspension only. */
  endsAt: string | null;
  createdAt: string;
}

/** The latest identity documents a professional sent: under review, approved, or refused with the reason (send again). */
export interface VerificationState {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reason: string | null;
  createdAt: string;
}

/** Where a professional stands, in `Me`. */
export interface MeProfessional {
  status: ProfessionalStatus;
  plan: Plan;
  /** When the admin approved the documents. Approved once is for good. */
  verifiedAt: string | null;
  /** Null until the documents are sent. */
  verification: VerificationState | null;
  /** Free period running, paid, or within the grace days of a late payment. */
  subscriptionActive: boolean;
  subscriptionStatus: SubscriptionStatus | null;
  /** Cancelled with paid days left, or 30 days bought: midnight after the last one, when new orders stop. */
  accessUntil: string | null;
  /** Verified and subscription active: shows to clients, gets orders, sends quotes. */
  working: boolean;
  /** Services booked and not finished: they go on while the professional is paused. */
  activeJobs: number;
  /** Free period with no way to pay chosen: the day it ends. After it the professional is paused until they choose one. */
  cardRequiredBy: string | null;
  /** The month's Pix while its code is out and not paid. */
  pixDue: { dueDate: string; overdue: boolean } | null;
}

/** Termos de Uso and Política de Privacidade, accepted at sign-up and again after each new version. */
export type LegalDocument = 'terms' | 'privacy';

/** `GET /legal/:document`. `text` is a markdown subset: `## heading`, `- item`, `**bold**` and paragraphs. */
export interface LegalDocumentContent {
  document: LegalDocument;
  title: string;
  version: string;
  text: string;
}

export interface ProfessionalSearchResult {
  id: string;
  name: string | null;
  photoUrl: string | null;
  description: string | null;
  /** Real average of the stars received; null without reviews. */
  rating: number | null;
  ratingCount: number;
}

/** Search bar of the home screen: a professional found by name, from any city, so the card shows city and categories. */
export interface ProfessionalNameResult extends ProfessionalSearchResult {
  city: string;
  state: string;
  categories: Pick<Category, 'id' | 'name' | 'slug'>[];
}

/** A professional the client saved with the heart. Same card as search. */
export type FavoriteProfessional = ProfessionalSearchResult;

/**
 * Average stars professionals gave a client. Each professional counts once, so `count` is how many of them rated.
 * `average` is null below 3: the app shows "Novo no Lebre".
 */
export interface ClientRating {
  average: number | null;
  count: number;
}

/** The client of an order as a professional sees it before quoting. */
export interface ClientCard {
  firstName: string | null;
  photoUrl: string | null;
  /** Set when this person deleted the account: the app shows "Conta excluída". Same on every person below. */
  deletedAt?: string | null;
}

/** Someone's latest review: each person shows once on a profile. */
export interface ReviewItem {
  stars: number;
  comment: string | null;
  /** Whether it rates the person's work as a professional or them as a client (stars only). */
  about?: 'PROFESSIONAL' | 'CLIENT';
  createdAt: string;
  /** Services the two completed together: the app shows "4 serviços juntos" from 2. */
  services: number;
  /** Who wrote it: the app opens their public profile (`GET /users/:id/profile`). */
  author: { id: string; name: string | null; photoUrl: string | null; isProfessional: boolean; deletedAt?: string | null };
}

/**
 * The profile of someone who is only a client, opened by tapping the author of a review (a professional
 * opens `ProfessionalProfile`). Only the city of the main address, never the street.
 */
export interface PublicUserProfile {
  id: string;
  name: string | null;
  photoUrl: string | null;
  /** City and state of the main address. */
  city: string | null;
  state: string | null;
  createdAt: string;
  asClient: ClientRating;
  /** Services hired through Lebre and completed. */
  completedAsClient: number;
  /** Services kept, out of 100: only cancellations and misses that weigh on them lower it. Null below 5 services. */
  clientKeptPercent: number | null;
  /** They work on Lebre: the app opens their professional profile instead. */
  isProfessional: boolean;
  /** I blocked this person: the "⋯" menu offers to unblock. Someone who blocked me answers 404 instead. */
  blockedByMe: boolean;
}

/** Reviews other people left about me. `average` and `count` are about my work, each person counting once. */
export interface MyReviews {
  average: number | null;
  count: number;
  reviews: ReviewItem[];
  /** My rating as a client, as professionals see it. */
  asClient: ClientRating;
  /** My services kept as a client, out of 100. Null below 5 services. */
  clientKeptPercent: number | null;
  /** Reviews professionals left while they wait for me: they show when I answer that the service is finished. */
  waiting: number;
}

/** A photo of finished work on a professional's profile, in the order they were added. */
export interface WorkPhoto {
  id: string;
  caption: string | null;
  /** Small copy for the profile. The full one (`url`) loads only when opened. */
  thumbUrl: string;
  url: string;
}

export interface ProfessionalProfile {
  userId: string;
  name: string | null;
  photoUrl: string | null;
  description: string | null;
  /** The city they serve ("Atende em Leopoldina, MG"), not the one of their address. */
  city: string;
  state: string;
  status: ProfessionalStatus;
  verifiedAt: string | null;
  createdAt: string;
  categories: { category: Pick<Category, 'id' | 'name' | 'slug'> }[];
  metrics: { averageRating: number | null; ratingCount: number } | null;
  workPhotos: WorkPhoto[];
  reviews: ReviewItem[];
  completedBookings: number;
  /** Services kept, out of 100: only cancellations and misses that weigh on them lower it. Null below 5 services. */
  keptPercent: number | null;
  /** The same, for the services they hired. */
  clientKeptPercent: number | null;
  /** Their rating as a client (stars professionals gave them), shown next to the rating for their work. */
  asClient: ClientRating;
  /** I blocked this professional: no order, message or favorite until I unblock. */
  blockedByMe: boolean;
}

/** The professional a direct order was sent to. */
export interface OrderTarget {
  userId: string;
  user: { name: string | null; photoUrl?: string | null; deletedAt?: string | null };
}

export interface OrderSummary {
  id: string;
  type: OrderType;
  status: OrderStatus;
  description: string;
  createdAt: string;
  expiresAt: string | null;
  /** Direct order the professional did not answer in time. */
  deadlineMissedAt?: string | null;
  /** When it last went out to the professionals: at creation, and again when it is reopened. */
  waveStartedAt?: string;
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
  created_at: string;
  expires_at: string | null;
  /** Last moment the client accepts for the start. Null: as soon as possible. */
  start_by: string | null;
  category: string;
  neighborhood: string;
  quote_count: number;
  /** Services kept, out of 100: only cancellations and misses that weigh on them lower it. Null below 5 services. */
  clientKeptPercent: number | null;
  /** For the category icon and color. */
  categorySlug: string;
  clientRating: ClientRating;
  /** Who asked, as in ride apps: first name and photo only. */
  client: ClientCard;
}

/** Where a service is: the street only for who is entitled to it, the neighborhood and city for the others. */
export type OrderDetailAddress = Partial<Pick<Address, 'text' | 'complement' | 'latitude' | 'longitude'>> &
  Pick<Address, 'neighborhood' | 'city'>;

export interface OrderDetail {
  id: string;
  clientId: string;
  type: OrderType;
  status: OrderStatus;
  description: string;
  createdAt: string;
  expiresAt: string | null;
  /** When it last went out to the professionals: at creation, and again when it is reopened. */
  waveStartedAt?: string;
  /** How long an open order has waited without quotes: 0 at first, 1 after 2 h, 2 after 24 h, 3 when it expired. */
  noQuoteStage?: number;
  /** Until when the client wants the service: the choice (3, 7 or 30 days) and the end of its last day. Null: as soon as possible. */
  startWithinDays: number | null;
  startBy: string | null;
  /** Why the client cancelled the order, when they said. */
  cancelReason?: string | null;
  cancelledAt?: string | null;
  /** Direct order the professional did not answer in time. */
  deadlineMissedAt?: string | null;
  /** Direct order: the professional refused it, and why. */
  declinedAt?: string | null;
  declineReason?: string | null;
  category: Category;
  targetProfessional: OrderTarget | null;
  photoUrls: string[];
  /** My quote as a professional. `booking`: the service it became, when it was accepted. */
  myQuote: { id: string; status: QuoteStatus; booking?: { status: BookingStatus } | null } | null;
  /** For professionals: how many of the client's services were kept, out of 100. Null for the client, and below 5 services. */
  clientKeptPercent?: number | null;
  /** For professionals: who asked (first name and photo). Null for the client. */
  client?: ClientCard | null;
  /** For professionals: the client's rating. Null for the client. */
  clientRating?: ClientRating | null;
  address: OrderDetailAddress;
}

export interface Quote {
  id: string;
  orderId: string;
  professionalId: string;
  amountCents: number;
  message: string | null;
  /** Days and hours the client can still pick, soonest first. The one picked, once accepted; all it offered, if it ended another way. */
  starts: string[];
  status: QuoteStatus;
  createdAt: string;
  professional: {
    userId: string;
    verifiedAt: string | null;
    /** Services kept, out of 100: only cancellations and misses that weigh on them lower it. Null below 5 services. */
    keptPercent: number | null;
    user: { name: string | null; photoUrl?: string | null; deletedAt?: string | null };
    metrics: { averageRating: number | null; ratingCount: number } | null;
  };
  /** The service it became, when it was accepted. */
  booking?: { status: BookingStatus } | null;
}

/** A quote I sent as a professional, with the order it answers. */
export interface MyQuote {
  id: string;
  orderId: string;
  amountCents: number;
  message: string | null;
  /** Same as in `Quote`. */
  starts: string[];
  status: QuoteStatus;
  createdAt: string;
  order: {
    id: string;
    type: OrderType;
    status: OrderStatus;
    description: string;
    category: { name: string; slug: string };
    /** Only the name and photo: no phone or full address before a booking. */
    client: { name: string | null; photoUrl?: string | null; deletedAt?: string | null };
  };
  /** The service it became, when it was accepted. */
  booking?: { status: BookingStatus } | null;
}

export interface BookingSummary {
  id: string;
  orderId: string;
  clientId: string;
  status: BookingStatus;
  scheduledStart: string;
  /** When the professional typed the client's code. Null: not started yet. */
  startedAt: string | null;
  completedByProAt: string | null;
  notDoneAt: string | null;
  completedAt: string | null;
  cancelledById: string | null;
  cancelledAt: string | null;
  /** When the client accepted the quote. */
  createdAt: string;
  client: { name: string | null; deletedAt: string | null };
  professional: { user: { name: string | null; deletedAt: string | null } };
  order: { description: string; category: { name: string; slug: string }; address: Pick<Address, 'neighborhood'> };
  quote: { amountCents: number };
}

export interface BookingDetail {
  id: string;
  orderId: string;
  clientId: string;
  professionalId: string;
  status: BookingStatus;
  scheduledStart: string;
  /** When the professional typed the client's code. Null: not started yet. */
  startedAt: string | null;
  /** What the client gives the professional on arrival. Only for the client, until it starts. */
  startCode: string | null;
  /** The professional finished it; empty again when the client answers that it is not finished. */
  completedByProAt: string | null;
  /** When the client last answered "Ainda não terminou". */
  notDoneAt: string | null;
  /** While the professional waits for the client: when it is completed by itself. */
  answerUntil: string | null;
  confirmedByClientAt: string | null;
  completedAt: string | null;
  cancelledById?: string | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  /** Cancelled or not started: whose percentage of kept services it lowers. */
  blamedId: string | null;
  /** When the client accepted the quote. */
  createdAt: string;
  /** Only the neighborhood and city for the professional once the service is cancelled or missed. */
  order: { type: OrderType; description: string; category: Category; address: OrderDetailAddress };
  /** The accepted quote, as the professional sent it. */
  quote: { amountCents: number; message: string | null; createdAt: string };
  client: { id: string; name: string | null; phone: string | null; photoUrl?: string | null; deletedAt?: string | null };
  professional: {
    userId: string;
    user: { name: string | null; phone: string | null; photoUrl?: string | null; deletedAt?: string | null };
  };
  /** My review, and the other side's. The professional's, only stars, shows to the client once the service is completed. */
  reviews: { authorId: string; stars: number; comment: string | null }[];
  /** Last moment to review (7 days after it was completed); null while it is not. */
  reviewUntil?: string | null;
  /** Chat between client and professional for this order. */
  conversationId: string | null;
}

/** One line of the list behind the bell. `data` has the ids of what it is about (`orderId`, `bookingId`...). */
export interface AppNotification {
  id: string;
  title: string;
  body: string;
  data: { type: string } & Record<string, unknown>;
  createdAt: string;
  /** Arrived after the person last looked at the list. */
  unread: boolean;
}

/** One per (client, professional). `order` is the latest order between them, if any. */
/** What matters most now between a client and a professional, in this order. */
export type ConversationStanding =
  /** The next service still to be finished. */
  | { kind: 'SERVICE'; scheduledStart: string; startedAt: string | null; completedByProAt: string | null }
  /** A quote waiting for the client's answer. */
  | { kind: 'QUOTE'; amountCents: number }
  /** A direct order waiting for the professional's quote. */
  | { kind: 'ORDER' }
  /** They finished a service, and nothing is open now. */
  | { kind: 'DONE' };

export interface ConversationSummary {
  id: string;
  orderId: string | null;
  clientId: string;
  professionalId: string;
  lastMessageAt: string;
  order: { id: string; status: OrderStatus; category: { name: string } } | null;
  /** Order or service still running between the two. While set, the client cannot make another order. */
  activeDeal: { orderId: string; bookingId: string | null } | null;
  /** I can order from the other side: I am the client here, or the client here is also a professional. */
  canOrder: boolean;
  /** Order or service still running where I am the client of the other side. In a chat where I am the client, same as `activeDeal`. */
  myDeal: { orderId: string; bookingId: string | null } | null;
  /** Where things stand between the two, for the line under the last message. Null: they never had an order. */
  standing: ConversationStanding | null;
  client: { name: string | null; photoUrl?: string | null; deletedAt?: string | null };
  professional: { user: { name: string | null; photoUrl?: string | null; deletedAt?: string | null } };
  messages: Message[];
  _count: { messages: number };
  /** One of the two blocked the other: the history stays, without a composer. */
  blocked: boolean;
  /** I made the block, so the chat offers to undo it. */
  blockedByMe: boolean;
}

/** Perfil > Conta > Usuários bloqueados. */
export interface BlockedUser {
  id: string;
  name: string | null;
  photoUrl: string | null;
  deletedAt: string | null;
  blockedAt: string;
}

/** Why a person is reported from their profile menu. */
export type ReportReason = 'HARASSMENT' | 'SCAM' | 'FAKE_PROFILE' | 'SPAM' | 'WORK_PHOTO' | 'OTHER';

/** One of my reports (Perfil > Minhas denúncias). Closed says only that it was analyzed, never the outcome. */
export interface MyReport {
  id: string;
  reason: ReportReason;
  details: string | null;
  /** Images in it now, with the added ones (up to MAX_REPORT_PHOTOS). Deleted some days after it is closed. */
  photoCount: number;
  status: 'OPEN' | 'CLOSED';
  createdAt: string;
  target: { id: string; name: string | null; photoUrl: string | null; deletedAt: string | null };
  /** What I added while it was open, oldest first. */
  additions: { id: string; details: string | null; photoCount: number; createdAt: string }[];
}

/** Answer of blocking (also of a report that blocks): services still booked between the two are not cancelled. */
export interface BlockResult {
  blocked: boolean;
  bookedServices: number;
}

export type MessageEvent =
  'QUOTE_SENT' | 'QUOTE_REJECTED' | 'QUOTE_WITHDRAWN' | 'ORDER_EXPIRED' | 'ORDER_DECLINED' | 'ORDER_CANCELLED' | 'BOOKING_CANCELLED';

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
  /** End of the free period: the first charge is on this day. */
  trialEndsAt: string;
  /** Null too while the first charge waits for the verification (`chargeOnHold`). */
  nextChargeAt: string | null;
  /** Card registered before the identity was verified: nothing is charged until the approval. */
  chargeOnHold: boolean;
  overdueSince: string | null;
  /** Cancelled with a month already paid: the professional keeps working until this moment, midnight after the last day. */
  accessUntil: string | null;
  /** Monthly price in reais, or null while the plan has no price. */
  price: number | null;
  /** Plans that can be chosen now: the ones with a price. */
  plans: Plan[];
  /** Ways to pay offered now. Neither: the app asks for nothing. */
  methods: BillingMethod[];
  /** The one chosen, or null. */
  billingMethod: BillingMethod | null;
  /** The next Pix to pay, or null when not paying by Pix. */
  pix: PixDue | null;
  /** The card registered with Asaas (brand and last digits only), or null when not paying by card. */
  card: { brand: string | null; last4: string | null } | null;
  /** Whether the professional's CPF is already saved; if not, the card form asks for it. */
  cpfOnFile: boolean;
  store: StoreSubscription;
  payments: { id: string; amountCents: number; status: string; paidAt: string | null; dueDate: string | null }[];
}

/** What can be bought in the App Store and Google Play, and what was. */
export interface StoreSubscription {
  /** Goes with the purchase, so the API knows whose it is. */
  accountToken: string;
  /** Product ids, the same in both stores. */
  products: Record<StoreProduct, string>;
  /** Whether the purchase works on each phone. */
  available: { ios: boolean; android: boolean };
  canBuy: Record<StoreProduct, boolean>;
  /** Day from which 30 more days can be bought, while there are paid days left. */
  buyAgainAt: string | null;
  /** Bought and not paid yet: a Pix still to be paid. */
  pending: boolean;
  current: { store: Store; product: StoreProduct; renews: boolean; expiresAt: string | null; test: boolean } | null;
}

/** `GET /orders/nearby-count`: open orders of the professional's city and categories in the last `days`. */
export interface NearbyOrdersCount {
  count: number;
  days: number;
}

export interface PixDue {
  dueDate: string;
  /** Day the code of this charge comes out. */
  opensAt: string;
  /** The code is out: it can be seen and paid. */
  open: boolean;
  overdue: boolean;
}

/** `GET /subscriptions/me/pix`: the month's Pix. `code` is null until it comes out, and once it is paid. */
export interface PixCode {
  due: PixDue | null;
  code: { amountCents: number; payload: string; qrCodeBase64: string } | null;
}

/**
 * Card registration (POST /subscriptions/me/activate). Sent once to the API, which passes it to Asaas
 * and keeps only the brand and the last 4 digits.
 */
export interface ActivateSubscriptionInput {
  number: string;
  expiryMonth: number;
  expiryYear: number;
  ccv: string;
  holderName: string;
  /** The professional's CPF, while the profile has none. */
  cpf?: string;
  /** The card holder's CPF, when the card is someone else's. */
  holderCpf?: string;
  /** This card takes the place of the one registered. */
  replace?: boolean;
}

export interface UploadUrl {
  path: string;
  uploadUrl: string;
}
