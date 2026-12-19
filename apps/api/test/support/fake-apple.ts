import { Injectable } from '@nestjs/common';

/** Stands in for Apple's token and revoke endpoints: no network, it records the codes exchanged and the tokens revoked. */
@Injectable()
export class FakeAppleAuthService {
  readonly clientId = 'com.lebre.app';
  readonly revoked: string[] = [];
  /** Set to make the next revoke fail, as Apple being down would. */
  failNextRevoke = false;

  async exchangeCode(code: string): Promise<string | null> {
    return code === 'refused' ? null : `refresh-for-${code}`;
  }

  async revoke(refreshToken: string): Promise<void> {
    if (this.failNextRevoke) {
      this.failNextRevoke = false;
      throw new Error('Apple is down');
    }
    this.revoked.push(refreshToken);
  }
}
