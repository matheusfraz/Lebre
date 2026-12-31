import { Module } from '@nestjs/common';
import { CitiesModule } from '../cities/cities.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { OrdersModule } from '../orders/orders.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AccountDeletionService } from './account-deletion.service';
import { PublicUsersController } from './public-users.controller';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [ConversationsModule, CitiesModule, OrdersModule, SubscriptionsModule],
  controllers: [UsersController, PublicUsersController],
  providers: [UsersService, AccountDeletionService],
  exports: [UsersService],
})
export class UsersModule {}
