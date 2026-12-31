import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { OrdersModule } from '../orders/orders.module';
import { ProfessionalsModule } from '../professionals/professionals.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AccountSanctionsService } from './account-sanctions.service';
import { AdminController } from './admin.controller';
import { AdminActionsService } from './admin-actions.service';
import { AdminService } from './admin.service';

@Module({
  imports: [ProfessionalsModule, OrdersModule, BookingsModule, SubscriptionsModule, ConversationsModule],
  controllers: [AdminController],
  providers: [AdminService, AdminActionsService, AccountSanctionsService],
  exports: [AdminService],
})
export class AdminModule {}
