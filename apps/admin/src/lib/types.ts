/** Answers of the API's /admin routes (apps/api/src/modules/admin). */

export interface Dashboard {
  accounts: { total: number; last7Days: number; last30Days: number; clientsOnly: number; professionals: number };
  professionals: { active: number; availableNow: number; verified: number; notVerified: number; suspended: number };
  subscriptions: Partial<Record<'TRIAL' | 'ACTIVE' | 'OVERDUE' | 'CANCELLED' | 'AWAITING_PAYMENT', number>>;
  ordersLast30Days: Partial<Record<string, number>>;
  byCity: { city: string; accounts: number; professionals: number; activeProfessionals: number }[];
  pending: { verifications: number; reports: number; noShows: number };
  generatedAt: string;
}

export interface Verification {
  id: string;
  professionalId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reason: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
  filesDeletedAt: string | null;
  /** Typed in the app with the CPF (YYYY-MM-DD). Empty on requests sent before it was asked. */
  birthDate: string | null;
  createdAt: string;
  professional: {
    city: string;
    description: string | null;
    createdAt: string;
    categories: string[];
    user: {
      id: string;
      name: string | null;
      email: string | null;
      phone: string | null;
      phoneVerifiedAt: string | null;
      createdAt: string;
      deletedAt: string | null;
    };
  };
}

export interface VerificationFiles {
  documentFront: string;
  documentBack: string;
  selfie: string;
  /** The CPF typed in the app, 11 digits. Only with the files, so seeing it is logged too. */
  cpf: string | null;
  birthDate: string | null;
}

export interface Person {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  createdAt: string;
  deletedAt: string | null;
  professional: { city: string } | null;
}

export interface Report {
  id: string;
  authorId: string;
  targetId: string;
  /** HARASSMENT | SCAM | FAKE_PROFILE | SPAM | OTHER */
  reason: string;
  details: string | null;
  status: 'OPEN' | 'REVIEWED' | 'DISMISSED';
  createdAt: string;
  reviewedAt: string | null;
  resolutionNote: string | null;
  author: Person;
  target: Person;
  reportsAgainstTarget: number;
}

/** "Não veio" that the professional answered with "Eu fui". */
export interface NoShow {
  id: string;
  status: 'CONTESTED' | 'CONFIRMED' | 'DISMISSED';
  /** When the client reported it, and when the professional contested. */
  createdAt: string;
  contestedAt: string | null;
  reviewedAt: string | null;
  resolutionNote: string | null;
  service: {
    id: string;
    scheduledStart: string;
    createdAt: string;
    completedByProAt: string | null;
    notDoneAt: string | null;
    quote: { amountCents: number };
    order: { description: string; category: { name: string } };
  };
  professional: Person;
  client: Person;
  /** No-shows this client reported that a professional contested, and how many of them were dismissed. */
  contestedByClient: number;
  dismissedByClient: number;
}

export interface NoShowMessage {
  id: string;
  by: 'client' | 'professional';
  text: string | null;
  hasPhoto: boolean;
  /** Set on a note the app wrote ("Ana enviou um orçamento"). */
  event: string | null;
  createdAt: string;
}

export interface AdminAction {
  id: string;
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  subjectId: string | null;
  note: string | null;
  createdAt: string;
  admin: { id: string; name: string | null; email: string | null } | null;
  subject: { id: string; name: string | null; email: string | null } | null;
}

export interface AdminUser {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  createdAt: string;
  /** The professional's city, or the city of the default address. */
  city: string | null;
  professional: { verified: boolean; suspended: boolean } | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type SignupRange = '7d' | '30d' | '12m' | 'all';

/** GET /admin/signups: the sign-up chart of a period. */
export interface Signups {
  range: SignupRange;
  unit: 'day' | 'month' | 'year';
  /** First day of the period (null for everything) and today, Brasília calendar. */
  from: string | null;
  to: string;
  buckets: { start: string; accounts: number; professionals: number }[];
  total: { accounts: number; professionals: number };
}
