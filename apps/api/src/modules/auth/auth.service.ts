import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { AuthUser, Role } from '../../common/types/auth-user';
import { PrismaService } from '../../database/prisma.service';

interface SupabaseClaims extends JWTPayload {
  sub: string;
  phone?: string;
  email?: string;
}

/**
 * Validates Supabase Auth tokens locally with the project's public keys (JWKS),
 * without calling Supabase on every request, and loads the matching user.
 */
@Injectable()
export class AuthService {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;
  private readonly issuer: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const supabaseUrl = config.getOrThrow<string>('SUPABASE_URL').replace(/\/$/, '');
    this.issuer = `${supabaseUrl}/auth/v1`;
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
  }

  async authenticate(token: string): Promise<AuthUser> {
    const claims = await this.verify(token);
    return this.loadUser(claims);
  }

  /** Same as authenticate, plus when the token expires (used by the socket gateway to drop stale connections). */
  async authenticateSession(token: string): Promise<{ user: AuthUser; expiresAt: Date }> {
    const claims = await this.verify(token);
    if (!claims.exp) throw new UnauthorizedException('Invalid or expired session');
    return { user: await this.loadUser(claims), expiresAt: new Date(claims.exp * 1000) };
  }

  private async verify(token: string): Promise<SupabaseClaims> {
    try {
      const { payload } = await jwtVerify<SupabaseClaims>(token, this.jwks, {
        issuer: this.issuer,
        audience: 'authenticated',
      });
      if (!payload.sub) throw new Error('missing sub');
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
  }

  /**
   * The first request after sign-up creates the user row (same id as Supabase Auth) with the e-mail used
   * to sign in. The phone is typed in the sign-up steps; the one in the token is only there once confirmed by SMS.
   */
  private async loadUser(claims: SupabaseClaims): Promise<AuthUser> {
    const confirmedPhone = claims.phone ? `+${claims.phone.replace(/^\+/, '')}` : null;
    const email = claims.email?.toLowerCase() || null;

    let user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      include: { professional: { select: { status: true, suspendedUntil: true } } },
    });
    if (!user) {
      user = await this.prisma.user.create({
        data: { id: claims.sub, email },
        include: { professional: { select: { status: true, suspendedUntil: true } } },
      });
    }
    if (user.deletedAt) throw new UnauthorizedException('This account was deleted');

    const roles: Role[] = ['client'];
    if (user.professional) roles.push('professional');
    if (user.isAdmin) roles.push('admin');

    const suspended =
      user.professional?.status === 'SUSPENDED' ||
      (!!user.professional?.suspendedUntil && user.professional.suspendedUntil > new Date());

    return { id: user.id, phone: user.phone, email: user.email, confirmedPhone, roles, suspended };
  }
}
