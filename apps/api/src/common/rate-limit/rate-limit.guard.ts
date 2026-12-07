import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { BusinessRules } from '../../config/business-rules';
import type { AuthUser } from '../types/auth-user';
import { RATE_LIMIT_KEY, SKIP_RATE_LIMIT_KEY } from './rate-limit.decorator';
import { RateLimiter, type RateLimitRule } from './rate-limiter';

/**
 * Global guard, registered after the AuthGuard so signed-in requests are counted per user.
 * Signed-out requests are counted per IP (main.ts trusts the first proxy, so on Fly.io it is the client IP).
 */
@Injectable()
export class RateLimitGuard implements CanActivate, OnModuleDestroy {
  private readonly limiter = new RateLimiter();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, targets)) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<Request & { user?: AuthUser }>();
    const response = http.getResponse<Response>();
    const who = request.user ? `user:${request.user.id}` : `ip:${request.ip}`;

    this.consume(`default:${who}`, BusinessRules.RATE_LIMITS.DEFAULT, response);
    const route = this.reflector.getAllAndOverride<RateLimitRule | undefined>(RATE_LIMIT_KEY, targets);
    if (route) this.consume(`${context.getClass().name}.${context.getHandler().name}:${who}`, route, response);
    return true;
  }

  onModuleDestroy(): void {
    this.limiter.stop();
  }

  private consume(key: string, rule: RateLimitRule, response: Response): void {
    const retryAfter = this.limiter.hit(key, rule);
    if (retryAfter > 0) {
      response.setHeader('Retry-After', String(retryAfter));
      throw new HttpException('Too many requests, try again later', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
