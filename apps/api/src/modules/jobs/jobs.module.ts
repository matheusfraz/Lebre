import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminModule } from '../admin/admin.module';
import { BookingsModule } from '../bookings/bookings.module';
import { OrdersModule } from '../orders/orders.module';
import { RankingModule } from '../ranking/ranking.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { SchedulerService } from './scheduler.service';

@Module({
  imports: [ScheduleModule.forRoot(), OrdersModule, BookingsModule, RankingModule, SubscriptionsModule, AdminModule],
  providers: [SchedulerService],
})
export class JobsModule {}
