import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { AppleSignInDto } from './dto/apple-sign-in.dto';
import { ReviewSignInDto } from './dto/review-sign-in.dto';
import { ReviewAccountService } from './review-account.service';
import { SocialSignInService } from './social-sign-in.service';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly social: SocialSignInService,
    private readonly review: ReviewAccountService,
  ) {}

  /** Called by the app right after login: creates the user on first access and returns roles. */
  @Get('session')
  session(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  /** Right after a Sign in with Apple: keeps what is needed to revoke it on account deletion, and the name. */
  @Post('apple')
  @HttpCode(204)
  @RateLimit(BusinessRules.RATE_LIMITS.APPLE_TOKEN)
  apple(@CurrentUser() user: AuthUser, @Body() dto: AppleSignInDto) {
    return this.social.appleSignedIn(user.id, dto);
  }

  /** App Store review account: the fixed PIN in place of the e-mail code. 401 for anything else. */
  @Public()
  @Post('review-sign-in')
  @HttpCode(200)
  @RateLimit(BusinessRules.RATE_LIMITS.REVIEW_SIGN_IN)
  reviewSignIn(@Body() dto: ReviewSignInDto) {
    return this.review.signIn(dto.email, dto.code);
  }
}
