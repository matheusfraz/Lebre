import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BusinessRules } from '../../config/business-rules';
import type { AuthUser } from '../../common/types/auth-user';
import { NotWhileSuspended } from '../sanctions/not-while-suspended.decorator';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { DeclineOrderDto } from './dto/decline-order.dto';
import { ListOrdersDto } from './dto/list-orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('photos/upload-url')
  @RateLimit(BusinessRules.RATE_LIMITS.UPLOAD_URL)
  photoUploadUrl(@CurrentUser() user: AuthUser) {
    return this.orders.createPhotoUploadUrl(user.id);
  }

  @Post()
  @NotWhileSuspended()
  @RateLimit(BusinessRules.RATE_LIMITS.CREATE_ORDER)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user, dto);
  }

  /** Orders I created, as a client. */
  @Get()
  listMine(@CurrentUser() user: AuthUser, @Query() query: ListOrdersDto) {
    return this.orders.listMine(user.id, query);
  }

  /** Orders I can quote, as a professional. */
  @Get('available')
  @Roles('professional')
  listAvailable(@CurrentUser() user: AuthUser, @Query() query: ListOrdersDto) {
    return this.orders.listAvailable(user, query);
  }

  /** How many orders came up lately in my city and categories: only the number, for who has no subscription. */
  @Get('nearby-count')
  @Roles('professional')
  countNearby(@CurrentUser() user: AuthUser) {
    return this.orders.countNearby(user);
  }

  @Get(':id')
  getById(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getById(user, id);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelOrderDto) {
    return this.orders.cancel(user, id, dto.reason);
  }

  @Post(':id/decline')
  @Roles('professional')
  @ApiOperation({ summary: 'Professional refuses a direct order, with a reason; the client can open it to everyone or cancel at once' })
  decline(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclineOrderDto) {
    return this.orders.decline(user, id, dto.reason);
  }

  @RateLimit(BusinessRules.RATE_LIMITS.CREATE_ORDER)
  @Post(':id/reopen')
  @NotWhileSuspended()
  @ApiOperation({ summary: 'Starts an expired or cancelled order over, open to every professional of the category in the city' })
  reopen(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.reopen(user, id);
  }

  @Post(':id/demand-alert')
  @RateLimit(BusinessRules.RATE_LIMITS.CREATE_ORDER)
  demandAlert(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.createDemandAlert(user, id);
  }
}
