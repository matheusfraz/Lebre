import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BusinessRules } from '../../config/business-rules';
import type { AuthUser } from '../../common/types/auth-user';
import { BookingsService } from './bookings.service';
import { ListBookingsDto } from './dto/list-bookings.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { NoShowsService } from './no-shows.service';
import { ReportIncidentDto } from './dto/report-incident.dto';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly noShows: NoShowsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListBookingsDto) {
    return this.bookings.listMine(user, query);
  }

  @Get(':id')
  getById(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.getById(user, id);
  }

  /** The professional finished the service. The client has 3 days to disagree. */
  @Post(':id/done')
  @Roles('professional')
  markDone(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.markDone(user, id);
  }

  /** The client finished the service, before or after the professional did: it is completed at once. */
  @Post(':id/confirm')
  confirm(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.confirm(user, id);
  }

  /** "Ainda não terminou", the client's answer to a finished service. Once per service. */
  @Post(':id/not-done')
  notDone(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.notDone(user, id);
  }

  /** "Eu fui", the professional's answer to a no-show, within 24 h. */
  @Post(':id/contest')
  @Roles('professional')
  contest(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.noShows.contest(user, id);
  }

  @Post(':id/incidents')
  @RateLimit(BusinessRules.RATE_LIMITS.REVIEW_OR_INCIDENT)
  reportIncident(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReportIncidentDto) {
    return this.bookings.reportIncident(user, id, dto);
  }

  /** Cancels a booked service. A reason is required; a client cancellation stays in their history. */
  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelBookingDto) {
    return this.bookings.cancel(user, id, dto.reason);
  }
}
