import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { SendFeedbackDto } from './dto/send-feedback.dto';
import { FeedbackService } from './feedback.service';

/** Perfil > Dar feedback: what someone thinks of the app. */
@ApiTags('feedback')
@ApiBearerAuth()
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  /** Whether the person can send one now, or from when. */
  @Get('me')
  mine(@CurrentUser() user: AuthUser) {
    return this.feedback.mine(user.id);
  }

  @Post()
  @RateLimit(BusinessRules.RATE_LIMITS.FEEDBACK)
  send(@CurrentUser() user: AuthUser, @Body() dto: SendFeedbackDto) {
    return this.feedback.send(user.id, dto);
  }
}
