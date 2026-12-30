import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BusinessRules } from '../../config/business-rules';
import type { AuthUser } from '../../common/types/auth-user';
import { NotWhileSuspended } from '../sanctions/not-while-suspended.decorator';
import { AcceptQuoteDto } from './dto/accept-quote.dto';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { QuotesService } from './quotes.service';

@ApiTags('quotes')
@ApiBearerAuth()
@Controller()
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post('orders/:orderId/quotes')
  @NotWhileSuspended()
  @Roles('professional')
  @RateLimit(BusinessRules.RATE_LIMITS.CREATE_QUOTE)
  create(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: CreateQuoteDto) {
    return this.quotes.create(user, orderId, dto);
  }

  /** Quotes I sent as a professional, newest first, with the order they answer. */
  @Get('quotes/mine')
  @Roles('professional')
  listMine(@CurrentUser() user: AuthUser) {
    return this.quotes.listMine(user);
  }

  @Get('orders/:orderId/quotes')
  list(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.quotes.listForOrder(user, orderId);
  }

  @Post('orders/:orderId/quotes/dismiss')
  @ApiOperation({ summary: 'Open order with every place taken: refuse all the quotes at once and ask other professionals' })
  dismissAll(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.quotes.dismissAll(user, orderId);
  }

  @Post('quotes/:id/accept')
  @NotWhileSuspended()
  accept(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AcceptQuoteDto) {
    return this.quotes.accept(user, id, dto);
  }

  @Post('quotes/:id/reject')
  reject(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotes.reject(user, id);
  }

  @Post('quotes/:id/withdraw')
  @Roles('professional')
  withdraw(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotes.withdraw(user, id);
  }
}
