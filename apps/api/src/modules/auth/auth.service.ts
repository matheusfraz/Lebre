import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { AuthUser, Role } from '../../common/types/auth-user';
import { parseAdminEmails } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma.service';
import { bannedError } from '../sanctions/account-errors';
import { banReason } from '../sanctions/account-notices';
import { isSuspended } from '../sanctions/account-standing';

interface SupabaseClaims extends JWTPayload {
  sub: string;
  phone?: string;
  email?: string;
  /** Authenticator assurance level: `aal2` once the session also passed the authenticator app code (MFA). */
  aal?: string;
  /** Profile data of the sign-in provider: Google puts the person's name here (Apple does not). */
  user_metadata?: { full_name?: unknown; name?: unknown };
}

/** The name Google gave, for a new account (the sign-up step still shows it to confirm). */
function providerName(claims: SupabaseClaims): string | null {
  const raw = claims.user_metadata?.full_name ?? claims.user_metadata?.name;
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  return name.length >= 2 ? name : null;
}

/**
 * Validates Supabase Auth tokens locally with the project's public keys (JWKS),
 * without calling Supabase on every request, and loads the matching user.
 */
@Injectable()
export class AuthService {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;
  private readonly issuer: string;
  private readonly adminEmails: string[];

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.adminEmails = parseAdminEmails(config.get<string>('ADMIN_EMAILS'));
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
   * to sign in (typed for the code, or Google's or Apple's), and the name when Google gave one. The phone is typed in the sign-up steps; the one in the token is only there once confirmed by SMS.
   */
  private async loadUser(claims: SupabaseClaims): Promise<AuthUser> {
    const confirmedPhone = claims.phone ? `+${claims.phone.replace(/^\+/, '')}` : null;
    const email = claims.email?.toLowerCase() || null;

    let user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      include: { professional: { select: { status: true } } },
    });
    if (!user) {
      // Right after a sign-in the app can send two requests at once (Apple: the token and `me`): the second
      // finds the row the first created.
      user = await this.prisma.user
        .create({
          data: { id: claims.sub, email, name: providerName(claims) },
          include: { professional: { select: { status: true } } },
        })
        .catch(async (error: unknown) => {
          const again = await this.prisma.user.findUnique({
            where: { id: claims.sub },
            include: { professional: { select: { status: true } } },
          });
          if (!again) throw error;
          return again;
        });
    }
    if (user.deletedAt) throw new UnauthorizedException({ message: 'This account was deleted', code: 'account_deleted' });
    if (user.bannedAt) throw bannedError(await banReason(this.prisma, user.id));

    const roles: Role[] = ['client'];
    if (user.professional) roles.push('professional');
    // Admin needs both the database flag and the e-mail on ADMIN_EMAILS (the e-mail of the token, the one
    // Supabase Auth confirmed), so a database change alone, or a leaked .env alone, makes nobody admin.
    if (user.isAdmin && !!email && this.adminEmails.includes(email)) roles.push('admin');

    const suspendedUntil = isSuspended(user) ? user.suspendedUntil : null;
    const suspended = !!suspendedUntil || user.professional?.status === 'SUSPENDED';

    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      confirmedPhone,
      roles,
      suspendedUntil,
      suspended,
      mfa: claims.aal === 'aal2',
    };
  }
}
