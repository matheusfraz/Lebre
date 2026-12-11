import { Injectable } from '@nestjs/common';

/** Stands in for the Supabase Auth admin API: no network, it only records which sign-ins were deleted. */
@Injectable()
export class FakeAuthAdminService {
  readonly deleted: string[] = [];
  /** Set to make the next call fail, as Supabase being down would. */
  failNext = false;

  async deleteUser(userId: string): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('Supabase Auth is down');
    }
    this.deleted.push(userId);
  }
}
