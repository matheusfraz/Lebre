import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { importPKCS8, SignJWT } from 'jose';

const APPLE = 'https://appleid.apple.com';

/** Encryption context of the refresh token kept on the user (`users.apple_refresh_token`). */
export const appleTokenContext = (userId: string) => `apple:${userId}`;

/**
 * Sign in with Apple, server side: turns the one-time authorization code the app gets at sign-in into a
 * refresh token, and revokes it when the account is deleted (App Store rule 5.1.1(v)). The sign-in itself
 * goes through Supabase Auth; this only exists for the revocation.
 *
 * Needs APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY (the .p8 key with "Sign in with Apple" enabled)
 * and APPLE_CLIENT_ID (the app's bundle id). Without them both calls do nothing.
 */
@Injectable()
export class AppleAuthService {
  private readonly logger = new Logger(AppleAuthService.name);
  private readonly teamId?: string;
  private readonly keyId?: string;
  private readonly privateKey?: string;
  readonly clientId: string;

  constructor(config: ConfigService) {
    this.teamId = config.get<string>('APPLE_TEAM_ID');
    this.keyId = config.get<string>('APPLE_KEY_ID');
    // In a .env the key is one line with literal "\n" between its lines.
    this.privateKey = config.get<string>('APPLE_PRIVATE_KEY')?.replace(/\\n/g, '\n');
    this.clientId = config.get<string>('APPLE_CLIENT_ID', 'com.lebre.app');
  }

  get configured(): boolean {
    return !!(this.teamId && this.keyId && this.privateKey);
  }

  /** The refresh token for this authorization code (valid 5 minutes, single use), or null if Apple refuses it. */
  async exchangeCode(code: string): Promise<string | null> {
    if (!this.configured) {
      this.logger.warn('Sign in with Apple is not configured (APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY): token not kept');
      return null;
    }
    const response = await fetch(`${APPLE}/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: await this.clientSecret(),
        code,
        grant_type: 'authorization_code',
      }),
    });
    if (!response.ok) {
      this.logger.warn(`Apple refused the authorization code: ${response.status}`);
      return null;
    }
    const body = (await response.json()) as { refresh_token?: string };
    return body.refresh_token ?? null;
  }

  /** Revokes the token: the Lebre leaves "Sign in with Apple" in the person's Apple account. Throws if Apple refuses. */
  async revoke(refreshToken: string): Promise<void> {
    if (!this.configured) throw new Error('Sign in with Apple is not configured');
    const response = await fetch(`${APPLE}/auth/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: await this.clientSecret(),
        token: refreshToken,
        token_type_hint: 'refresh_token',
      }),
    });
    if (!response.ok) throw new Error(`Apple revoke failed: ${response.status}`);
  }

  /** Apple's client secret is a short-lived JWT signed with the .p8 key. */
  private async clientSecret(): Promise<string> {
    const key = await importPKCS8(this.privateKey!, 'ES256');
    return new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: this.keyId! })
      .setIssuer(this.teamId!)
      .setSubject(this.clientId)
      .setAudience(APPLE)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(key);
  }
}
