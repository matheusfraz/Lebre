import { SetMetadata } from '@nestjs/common';
import type { Role } from '../types/auth-user';

export const ROLES_KEY = 'roles';

/** Restricts a route to users with at least one of the given roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const ADMIN_WITHOUT_MFA_KEY = 'adminWithoutMfa';

/**
 * Admin routes need a session that passed the authenticator app code (MFA). This one route does not:
 * the admin site calls it right after the e-mail code, to know whether to ask for that code.
 */
export const AdminWithoutMfa = () => SetMetadata(ADMIN_WITHOUT_MFA_KEY, true);
