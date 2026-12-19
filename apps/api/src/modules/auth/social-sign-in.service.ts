import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AppleAuthService, appleTokenContext } from '../../integrations/apple/apple-auth.service';
import { EncryptionService } from '../../integrations/crypto/encryption.service';
import type { AppleSignInDto } from './dto/apple-sign-in.dto';

/**
 * Google and Apple sign in through Supabase Auth, in the app. What is left for the API:
 * - Apple: keep the refresh token (from the authorization code) so the account deletion can revoke it,
 *   and save the name, which Apple gives only on the first sign-in and never puts in the token.
 * - Google: the name comes in the token (`user_metadata`) and is saved when the user is created (auth.service).
 */
@Injectable()
export class SocialSignInService {
  private readonly logger = new Logger(SocialSignInService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly appleAuth: AppleAuthService,
    private readonly encryption: EncryptionService,
  ) {}

  async appleSignedIn(userId: string, dto: AppleSignInDto): Promise<void> {
    const name = [dto.givenName, dto.familyName]
      .map((part) => part?.trim().replace(/\s+/g, ' '))
      .filter(Boolean)
      .join(' ');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
    const token = await this.appleAuth.exchangeCode(dto.authorizationCode).catch((error) => {
      this.logger.error(`Apple token exchange failed: ${String(error)}`);
      return null;
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(name.length >= 2 && !user.name ? { name } : {}),
        ...(token ? { appleRefreshToken: this.encryption.encrypt(token, appleTokenContext(userId)) } : {}),
      },
    });
  }
}
