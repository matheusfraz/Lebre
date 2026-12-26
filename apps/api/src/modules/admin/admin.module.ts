import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { AdminController } from './admin.controller';
import { AdminActionsService } from './admin-actions.service';
import { AdminNoShowsService } from './admin-no-shows.service';
import { AdminService } from './admin.service';

@Module({
  imports: [BookingsModule],
  controllers: [AdminController],
  providers: [AdminService, AdminActionsService, AdminNoShowsService],
  exports: [AdminService],
})
export class AdminModule {}
