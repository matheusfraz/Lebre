import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AdminWithoutMfa, Roles } from '../../common/decorators/roles.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BusinessRules } from '../../config/business-rules';
import type { AuthUser } from '../../common/types/auth-user';
import { AccountSanctionsService } from './account-sanctions.service';
import { AdminService } from './admin.service';
import { ListFeedbackDto } from './dto/list-feedback.dto';
import { SignInCodeDto } from './dto/sign-in-code.dto';
import { ListSanctionsDto } from './dto/list-sanctions.dto';
import { ListUsersDto } from './dto/list-users.dto';
import { SignupsDto } from './dto/signups.dto';
import { ListVerificationsDto } from './dto/list-verifications.dto';
import { CloseReportDto, ListReportsDto } from './dto/report.dto';
import { ReviewVerificationDto } from './dto/review-verification.dto';
import { SanctionUserDto } from './dto/sanction-user.dto';
import { UpdateQueueItemDto } from './dto/update-queue-item.dto';

@ApiTags('admin')
@ApiBearerAuth()
/**
 * Used by the admin site (apps/admin). Every route needs an account that is admin (is_admin in the database
 * AND its e-mail on ADMIN_EMAILS) and a session that passed the authenticator app code, except `session`
 * (needs the account, not the code) and `sign-in-code` (signed out).
 */
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly sanctions: AccountSanctionsService,
  ) {}

  /** Signed out on purpose: the e-mail code is sent only if the e-mail may get in, with the same answer for all. */
  @Post('sign-in-code')
  @Public()
  @Roles()
  @RateLimit(BusinessRules.RATE_LIMITS.ADMIN_SIGN_IN_CODE)
  @HttpCode(202)
  signInCode(@Body() dto: SignInCodeDto) {
    return this.admin.requestSignInCode(dto.email);
  }

  @Get('session')
  @AdminWithoutMfa()
  session(@CurrentUser() user: AuthUser) {
    return this.admin.session(user);
  }

  @Get('dashboard')
  dashboard() {
    return this.admin.dashboard();
  }

  @Get('signups')
  signups(@Query() query: SignupsDto) {
    return this.admin.signups(query);
  }

  @Get('users')
  users(@Query() query: ListUsersDto) {
    return this.admin.listUsers(query);
  }

  /** One account: how it stands, every warning, suspension and ban, and what a new one would close. */
  @Get('users/:id')
  user(@Param('id', ParseUUIDPipe) id: string) {
    return this.sanctions.account(id);
  }

  /** Warns, suspends or bans. The person reads the reason. */
  @Post('users/:id/sanctions')
  sanctionUser(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SanctionUserDto) {
    return this.sanctions.apply(user, id, dto);
  }

  /** Who is suspended or banned now, or what was given before. */
  @Get('sanctions')
  listSanctions(@Query() query: ListSanctionsDto) {
    return this.sanctions.list(query);
  }

  /** Undoes a warning, a suspension or a ban. */
  @Post('sanctions/:id/lift')
  liftSanction(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.sanctions.lift(user, id);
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

  /** What people think of the app (Perfil > Dar feedback). */
  @Get('feedback')
  feedback(@Query() query: ListFeedbackDto) {
    return this.admin.listFeedback(query);
  }

  @Get('reports')
  reports(@Query() query: ListReportsDto) {
    return this.admin.listReports(query);
  }

  @Get('reports/:id/photos')
  reportPhotos(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.getReportPhotos(user, id);
  }

  @Delete('reports/:id/work-photo')
  deleteReportedWorkPhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deleteReportedWorkPhoto(user, id);
  }

  @Patch('reports/:id')
  closeReport(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseReportDto) {
    return this.admin.closeReport(user, id, dto);
  }
}
