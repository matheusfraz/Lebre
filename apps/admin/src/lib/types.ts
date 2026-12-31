/** Answers of the API's /admin routes (apps/api/src/modules/admin). */

export interface Dashboard {
  accounts: { total: number; last7Days: number; last30Days: number; clientsOnly: number; professionals: number };
  professionals: { active: number; availableNow: number; verified: number; notVerified: number; suspended: number };
  subscriptions: Partial<Record<'TRIAL' | 'ACTIVE' | 'OVERDUE' | 'CANCELLED' | 'AWAITING_PAYMENT' | 'PREPAID', number>>;
  ordersLast30Days: Partial<Record<string, number>>;
  byCity: { city: string; accounts: number; professionals: number; activeProfessionals: number }[];
  pending: { verifications: number; reports: number };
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
  suspendedUntil: string | null;
  bannedAt: string | null;
  professional: { city: string } | null;
}

export interface Report {
  id: string;
  authorId: string;
  targetId: string;
  /** HARASSMENT | SCAM | FAKE_PROFILE | SPAM | WORK_PHOTO | OTHER */
  reason: string;
  details: string | null;
  /** Images attached by who reported. They open with GET /admin/reports/:id/photos. */
  photoCount: number;
  photosDeletedAt: string | null;
  /** The work photo of the target it is about (reason WORK_PHOTO). Null once it is off the profile. */
  workPhoto: { id: string; caption: string | null; thumbUrl: string; url: string } | null;
  status: 'OPEN' | 'REVIEWED' | 'DISMISSED';
  createdAt: string;
  reviewedAt: string | null;
  resolutionNote: string | null;
  author: Person;
  target: Person;
  /** What the author added while it was open, oldest first. Its images are in photoCount too. */
  additions: { id: string; details: string | null; photoCount: number; createdAt: string }[];
  /** How many different people reported the target, whatever came of it. */
  reportedByPeople: number;
  /** The punishment given from this report, if any. */
  sanction: Pick<Sanction, 'kind' | 'endsAt' | 'liftedAt'> | null;
}

/** What someone thinks of the app, sent from the profile in the app. */
export interface Feedback {
  id: string;
  stars: number;
  comment: string | null;
  createdAt: string;
  user: { id: string; name: string | null; professional: { city: string } | null };
}

export interface FeedbackList extends Page<Feedback> {
  /** Of everyone, whatever the filter. */
  summary: { count: number; average: number | null; byStars: { stars: number; count: number }[] };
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
  professional: { verified: boolean } | null;
  suspendedUntil: string | null;
  bannedAt: string | null;
}

export type SanctionKind = 'WARNING' | 'SUSPENSION' | 'BAN';

export interface Sanction {
  id: string;
  kind: SanctionKind;
  reason: string;
  /** Suspension only: the midnight after its last day. */
  endsAt: string | null;
  reportId: string | null;
  /** When the person closed the notice in the app. */
  seenAt: string | null;
  liftedAt: string | null;
  createdAt: string;
}

/** GET /admin/sanctions. */
export interface ListedSanction extends Sanction {
  user: Pick<AdminUser, 'id' | 'name' | 'suspendedUntil' | 'bannedAt'> & { professional: boolean };
}

/** GET /admin/users/:id. */
export interface Account {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  createdAt: string;
  isAdmin: boolean;
  suspendedUntil: string | null;
  bannedAt: string | null;
  professional: { verified: boolean; paying: boolean } | null;
  /** Newest first. */
  sanctions: Sanction[];
  /** How many different people reported this one. */
  reportedByPeople: number;
  openWork: { bookedServices: number; openOrders: number; activeQuotes: number };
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
