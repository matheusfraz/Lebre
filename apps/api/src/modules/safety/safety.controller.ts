import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { AddToReportDto, ReportUserDto } from './dto/report-user.dto';
import { SafetyService } from './safety.service';

/** Block and report, from the "⋯" menu of a profile. */
@ApiTags('safety')
@ApiBearerAuth()
@Controller('users')
export class SafetyController {
  constructor(private readonly safety: SafetyService) {}

  /** Perfil > Conta > Usuários bloqueados. */
  @Get('me/blocks')
  listBlocked(@CurrentUser() user: AuthUser) {
    return this.safety.listBlocked(user.id);
  }

  @Put(':id/block')
  @RateLimit(BusinessRules.RATE_LIMITS.SAFETY)
  block(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.safety.block(user.id, id);
  }

  @Delete(':id/block')
  @RateLimit(BusinessRules.RATE_LIMITS.SAFETY)
  unblock(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.safety.unblock(user.id, id);
  }

  /** One-time link to send an image of a report (up to 3), before the report itself. */
  @Post('me/report-photos/upload-url')
  @RateLimit(BusinessRules.RATE_LIMITS.UPLOAD_URL)
  reportPhotoUploadUrl(@CurrentUser() user: AuthUser) {
    return this.safety.createReportPhotoUploadUrl(user.id);
  }

  /** Perfil > Conta > Minhas denúncias. */
  @Get('me/reports')
  myReports(@CurrentUser() user: AuthUser) {
    return this.safety.listMyReports(user.id);
  }

  /** More text or images for a report of mine that is still open. */
  @Post('me/reports/:id/additions')
  @RateLimit(BusinessRules.RATE_LIMITS.SAFETY)
  addToReport(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddToReportDto) {
    return this.safety.addToReport(user.id, id, dto);
  }

  @Post(':id/reports')
  @RateLimit(BusinessRules.RATE_LIMITS.SAFETY)
  report(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReportUserDto) {
    return this.safety.report(user.id, id, dto);
  }
}
