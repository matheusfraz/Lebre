import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminActionsService } from './admin-actions.service';
import { AdminService } from './admin.service';

@Module({
  controllers: [AdminController],
  providers: [AdminService, AdminActionsService],
  exports: [AdminService],
})
export class AdminModule {}
