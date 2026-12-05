import { Body, Controller, Get, Headers, HttpCode, Ip, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { ActivateSubscriptionDto } from './dto/activate-subscription.dto';
import type { AsaasWebhookDto } from './dto/asaas-webhook.dto';
import { ChangePlanDto } from './dto/change-plan.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('subscriptions')
@Controller()
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @ApiBearerAuth()
  @Roles('professional')
  @Get('subscriptions/me')
  getMine(@CurrentUser() user: AuthUser) {
    return this.subscriptions.getMine(user);
  }

  @ApiBearerAuth()
  @Roles('professional')
  @Post('subscriptions/me/activate')
  activate(@CurrentUser() user: AuthUser, @Body() dto: ActivateSubscriptionDto, @Ip() ip: string) {
    return this.subscriptions.activate(user, dto, ip);
  }

  @ApiBearerAuth()
  @Roles('professional')
  @Patch('subscriptions/me/plan')
  changePlan(@CurrentUser() user: AuthUser, @Body() dto: ChangePlanDto) {
    return this.subscriptions.changePlan(user, dto.plan);
  }

  @ApiBearerAuth()
  @Roles('professional')
  @Post('subscriptions/me/cancel')
  cancel(@CurrentUser() user: AuthUser) {
    return this.subscriptions.cancel(user);
  }

  @Public()
  @ApiExcludeEndpoint()
  @Post('webhooks/asaas')
  @HttpCode(200)
  webhook(@Headers('asaas-access-token') token: string | undefined, @Body() body: AsaasWebhookDto) {
    return this.subscriptions.handleWebhook(token, body);
  }
}
