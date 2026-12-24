import { Body, Controller, Get, Headers, HttpCode, Ip, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RateLimit, SkipRateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BusinessRules } from '../../config/business-rules';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { ActivateSubscriptionDto } from './dto/activate-subscription.dto';
import { ChangePlanDto } from './dto/change-plan.dto';
import { ChoosePixDto } from './dto/choose-pix.dto';
import { PixService } from './pix.service';
import { AsaasWebhookService } from './asaas-webhook.service';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('subscriptions')
@Controller()
export class SubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly pix: PixService,
    private readonly asaasWebhook: AsaasWebhookService,
  ) {}

  @ApiBearerAuth()
  @Roles('professional')
  @Get('subscriptions/me')
  getMine(@CurrentUser() user: AuthUser) {
    return this.subscriptions.getMine(user);
  }

  @ApiBearerAuth()
  @Roles('professional')
  @RateLimit(BusinessRules.RATE_LIMITS.BILLING)
  @Post('subscriptions/me/activate')
  activate(@CurrentUser() user: AuthUser, @Body() dto: ActivateSubscriptionDto, @Ip() ip: string) {
    // Asaas wants the phone's IPv4 as is, not in its IPv6-mapped form ("::ffff:1.2.3.4").
    return this.subscriptions.activate(user, dto, ip.replace(/^::ffff:/, ''));
  }

  @ApiBearerAuth()
  @Roles('professional')
  @RateLimit(BusinessRules.RATE_LIMITS.BILLING)
  @Post('subscriptions/me/pix')
  choosePix(@CurrentUser() user: AuthUser, @Body() dto: ChoosePixDto) {
    return this.subscriptions.choosePix(user, dto);
  }

  @ApiBearerAuth()
  @Roles('professional')
  @RateLimit(BusinessRules.RATE_LIMITS.PIX_CODE)
  @Get('subscriptions/me/pix')
  pixCode(@CurrentUser() user: AuthUser) {
    return this.pix.code(user);
  }

  @ApiBearerAuth()
  @Roles('professional')
  @RateLimit(BusinessRules.RATE_LIMITS.BILLING)
  @Patch('subscriptions/me/plan')
  changePlan(@CurrentUser() user: AuthUser, @Body() dto: ChangePlanDto) {
    return this.subscriptions.changePlan(user, dto.plan);
  }

  @ApiBearerAuth()
  @Roles('professional')
  @RateLimit(BusinessRules.RATE_LIMITS.BILLING)
  @Post('subscriptions/me/cancel')
  cancel(@CurrentUser() user: AuthUser) {
    return this.subscriptions.cancel(user);
  }

  @Public()
  @SkipRateLimit()
  @ApiExcludeEndpoint()
  @Post('webhooks/asaas')
  @HttpCode(200)
  webhook(@Headers('asaas-access-token') token: string | undefined, @Body() body: unknown) {
    return this.asaasWebhook.handle(token, body);
  }
}
