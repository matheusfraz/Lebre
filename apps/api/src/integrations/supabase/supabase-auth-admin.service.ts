import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Supabase Auth admin calls, made with the server-only service role key. Used to remove the sign-in
 * itself when an account is deleted, so the e-mail can start a new account later.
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
