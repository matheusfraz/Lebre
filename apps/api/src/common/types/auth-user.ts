export type Role = 'client' | 'professional' | 'admin';

/** The user attached to every authenticated request by the AuthGuard. */
export interface AuthUser {
  id: string;
  phone: string | null;
  email: string | null;
  /** The phone Supabase Auth confirmed by SMS (in the token), only after a professional confirms theirs. */
  confirmedPhone: string | null;
  roles: Role[];
  /** Professional profile is suspended from open orders. */
  suspended: boolean;
  /** This session passed the second step (the authenticator app code): Supabase's `aal` claim is `aal2`. */
  mfa: boolean;
}
