import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from '../../common/types/auth-user';
import { suspendedError } from './account-errors';
import { NOT_WHILE_SUSPENDED_KEY } from './not-while-suspended.decorator';

/** Routes marked with @NotWhileSuspended(). A banned account never gets here: AuthService refuses it. */
@Injectable()
export class SuspensionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.reflector.getAllAndOverride<boolean>(NOT_WHILE_SUSPENDED_KEY, [context.getHandler(), context.getClass()])) return true;
    const { user } = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (user?.suspendedUntil) throw suspendedError(user.suspendedUntil);
    return true;
  }
}
