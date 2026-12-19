import { Injectable } from '@nestjs/common';

/** Stands in for the Supabase Auth admin API: no network, it records which sign-ins were deleted and created. */
@Injectable()
export class FakeAuthAdminService {
  readonly deleted: string[] = [];
  readonly magicLinks: string[] = [];
  /** Set to make the next call fail, as Supabase being down would. */
  failNext = false;

  async deleteUser(userId: string): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('Supabase Auth is down');
    }
    this.deleted.push(userId);
  }

  async magicLinkTokenHash(email: string): Promise<string> {
    this.magicLinks.push(email);
    return `hash-for-${email}`;
  }
}
