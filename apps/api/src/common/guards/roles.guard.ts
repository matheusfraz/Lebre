import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ADMIN_WITHOUT_MFA_KEY, ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthUser, Role } from '../types/auth-user';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (!required || required.length === 0) return true;

    const user = context.switchToHttp().getRequest<{ user?: AuthUser }>().user;
    if (!user || !required.some((role) => user.roles.includes(role))) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    // Admin-only routes also need the second step (authenticator app code) in this session.
    const adminOnly = required.length === 1 && required[0] === 'admin';
    if (adminOnly && !user.mfa && !this.reflector.getAllAndOverride<boolean>(ADMIN_WITHOUT_MFA_KEY, targets)) {
      throw new ForbiddenException({ message: 'Two-step sign-in required', code: 'mfa_required' });
    }
    return true;
  }
}
