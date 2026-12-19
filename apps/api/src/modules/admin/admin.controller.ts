import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AdminWithoutMfa, Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { AdminService } from './admin.service';
import { ListVerificationsDto } from './dto/list-verifications.dto';
import { CloseReportDto, ListReportsDto } from './dto/report.dto';
import { ReviewVerificationDto } from './dto/review-verification.dto';
import { UpdateQueueItemDto } from './dto/update-queue-item.dto';

@ApiTags('admin')
@ApiBearerAuth()
/**
 * Used by the admin site (apps/admin). Every route needs an account that is admin (is_admin in the database
 * AND its e-mail on ADMIN_EMAILS) and a session that passed the authenticator app code, except `session`.
 */
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('session')
  @AdminWithoutMfa()
  session(@CurrentUser() user: AuthUser) {
    return this.admin.session(user);
  }

  @Get('dashboard')
  dashboard() {
    return this.admin.dashboard();
  }

  @Get('actions')
  actions() {
    return this.admin.listActions();
  }

  @Get('queue')
  queue() {
    return this.admin.listQueue();
  }

  @Patch('queue/:id')
  updateQueueItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateQueueItemDto) {
    return this.admin.updateQueueItem(id, dto);
  }

  @Get('verifications')
  verifications(@Query() query: ListVerificationsDto) {
    return this.admin.listVerifications(query);
  }

  @Get('verifications/:id/files')
  verificationFiles(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.getVerificationFiles(user, id);
  }

  @Post('verifications/:id/review')
  reviewVerification(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewVerificationDto) {
    return this.admin.reviewVerification(user, id, dto);
  }

  @Get('demand')
  demand() {
    return this.admin.demandReport();
  }

  @Get('reports')
  reports(@Query() query: ListReportsDto) {
    return this.admin.listReports(query);
  }

  @Patch('reports/:id')
  closeReport(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseReportDto) {
    return this.admin.closeReport(user, id, dto);
  }
}
