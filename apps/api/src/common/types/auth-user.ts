export type Role = 'client' | 'professional' | 'admin';

/** The user attached to every authenticated request by the AuthGuard. */
export interface AuthUser {
  id: string;
  phone: string | null;
  email: string | null;
  roles: Role[];
  /** Professional profile is suspended from open orders. */
  suspended: boolean;
}
