import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { AdminService } from './admin.service';
import { ReviewVerificationDto } from './dto/review-verification.dto';
import { UpdateQueueItemDto } from './dto/update-queue-item.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('queue')
  queue() {
    return this.admin.listQueue();
  }

  @Patch('queue/:id')
  updateQueueItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateQueueItemDto) {
    return this.admin.updateQueueItem(id, dto);
  }

  @Get('verifications')
  verifications() {
    return this.admin.listPendingVerifications();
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
  reports() {
    return this.admin.listReports();
  }
}
