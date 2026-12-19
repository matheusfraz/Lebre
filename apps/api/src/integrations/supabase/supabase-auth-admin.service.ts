import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Supabase Auth admin calls, made with the server-only service role key. Used to remove the sign-in
 * itself when an account is deleted, so the e-mail can start a new account later, to sign the App Store
 * review account in without sending it an e-mail, and to send the admin site's e-mail code.
 */
@Injectable()
export class SupabaseAuthAdminService {
  private readonly logger = new Logger(SupabaseAuthAdminService.name);
  private readonly baseUrl: string;
  private readonly serviceKey?: string;

  constructor(config: ConfigService) {
    this.baseUrl = `${config.getOrThrow<string>('SUPABASE_URL').replace(/\/$/, '')}/auth/v1`;
    this.serviceKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
  }

  /**
   * A one-time sign-in for this e-mail, without sending any e-mail: the hashed token the app exchanges with
   * `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })`. Creates the Auth user (e-mail confirmed) if it does not exist.
   */
  async magicLinkTokenHash(email: string): Promise<string> {
    let response = await this.admin('POST', '/admin/generate_link', { type: 'magiclink', email });
    if (!response.ok && [404, 422].includes(response.status)) {
      const created = await this.admin('POST', '/admin/users', { email, email_confirm: true });
      if (!created.ok && created.status !== 422) this.logger.error(`Auth admin create user failed: ${created.status}`);
      response = await this.admin('POST', '/admin/generate_link', { type: 'magiclink', email });
    }
    const body = response.ok ? ((await response.json()) as { hashed_token?: string; properties?: { hashed_token?: string } }) : null;
    const hash = body?.hashed_token ?? body?.properties?.hashed_token;
    if (!hash) {
      this.logger.error(`Auth admin generate_link failed: ${response.status}`);
      throw new InternalServerErrorException('Could not create the sign-in');
    }
    return hash;
  }

  /**
   * Sends the 6-digit sign-in code by e-mail (Supabase's own e-mail), only to an Auth user that already exists:
   * never creates one. Used by the admin site, after the API checked that the e-mail may get in.
   */
  async sendEmailCode(email: string): Promise<void> {
    if (!this.serviceKey) throw new InternalServerErrorException('Auth admin is not configured (SUPABASE_SERVICE_ROLE_KEY)');
    const response = await fetch(`${this.baseUrl}/otp`, {
      method: 'POST',
      headers: { apikey: this.serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, create_user: false }),
    });
    if (!response.ok) {
      this.logger.error(`Auth send e-mail code failed: ${response.status}`);
      throw new InternalServerErrorException('Could not send the code');
    }
  }

  private admin(method: string, path: string, body: unknown): Promise<Response> {
    if (!this.serviceKey) throw new InternalServerErrorException('Auth admin is not configured (SUPABASE_SERVICE_ROLE_KEY)');
    return fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /** Removes the Supabase Auth user. A user already removed (404) counts as done. */
  async deleteUser(userId: string): Promise<void> {
    if (!this.serviceKey) throw new InternalServerErrorException('Auth admin is not configured (SUPABASE_SERVICE_ROLE_KEY)');
    const response = await fetch(`${this.baseUrl}/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey },
    });
    if (response.ok || response.status === 404) return;
    this.logger.error(`Auth admin DELETE user failed: ${response.status}`);
    throw new InternalServerErrorException('Could not delete the sign-in');
  }
}
