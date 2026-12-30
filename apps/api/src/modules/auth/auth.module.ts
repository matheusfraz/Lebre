import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RateLimitGuard } from '../../common/rate-limit/rate-limit.guard';
import { SuspensionGuard } from '../sanctions/suspension.guard';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { ReviewAccountService } from './review-account.service';
import { SocialSignInService } from './social-sign-in.service';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    SocialSignInService,
    ReviewAccountService,
    // Order matters: authenticate first, then count the request per user, then check roles and suspension.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: SuspensionGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
