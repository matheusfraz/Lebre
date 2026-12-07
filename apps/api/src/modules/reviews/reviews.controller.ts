import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@ApiBearerAuth()
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('bookings/:bookingId/reviews')
  @RateLimit(BusinessRules.RATE_LIMITS.REVIEW_OR_INCIDENT)
  create(@CurrentUser() user: AuthUser, @Param('bookingId', ParseUUIDPipe) bookingId: string, @Body() dto: CreateReviewDto) {
    return this.reviews.create(user, bookingId, dto);
  }

  @Get('users/:userId/reviews')
  listForUser(@Param('userId', ParseUUIDPipe) userId: string, @Query() query: PaginationQueryDto) {
    return this.reviews.listForUser(userId, query);
  }
}
