import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import { BusinessRules } from '../../config/business-rules';
import { SupabaseAuthAdminService } from '../../integrations/supabase/supabase-auth-admin.service';

const HOUR = 3_600_000;

const sameText = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/**
 * The App Store review account. Apple's reviewer cannot read our e-mails, so REVIEW_ACCOUNT_EMAIL signs in
 * with the fixed REVIEW_ACCOUNT_PIN, typed where the e-mail code goes. Only that e-mail; off while the two
 * variables are empty. After REVIEW_ACCOUNT_MAX_FAILURES_PER_HOUR wrong PINs it refuses even the right one
 * until the hour ends. Every refusal is the same 401, so the endpoint says nothing about which e-mail it is.
 */
@Injectable()
export class ReviewAccountService {
  private readonly email?: string;
  private readonly pin?: string;
  private failures = { count: 0, resetAt: 0 };

  constructor(
    config: ConfigService,
    private readonly authAdmin: SupabaseAuthAdminService,
  ) {
    this.email = config.get<string>('REVIEW_ACCOUNT_EMAIL')?.trim().toLowerCase() || undefined;
    this.pin = config.get<string>('REVIEW_ACCOUNT_PIN') || undefined;
  }

  /** The hashed token the app exchanges with Supabase for a session (no e-mail is sent). */
  async signIn(email: string, code: string): Promise<{ tokenHash: string }> {
    const refused = new UnauthorizedException('Invalid or expired code');
    if (!this.email || !this.pin || !sameText(email.trim().toLowerCase(), this.email)) throw refused;

    const now = Date.now();
    if (this.failures.resetAt <= now) this.failures = { count: 0, resetAt: now + HOUR };
    if (this.failures.count >= BusinessRules.REVIEW_ACCOUNT_MAX_FAILURES_PER_HOUR) throw refused;
    if (!sameText(code, this.pin)) {
      this.failures.count += 1;
      throw refused;
    }
    return { tokenHash: await this.authAdmin.magicLinkTokenHash(this.email) };
  }
}
