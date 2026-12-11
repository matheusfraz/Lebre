import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module';
import { AccountDeletionService } from './account-deletion.service';
import { PublicUsersController } from './public-users.controller';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [ConversationsModule],
  controllers: [UsersController, PublicUsersController],
  providers: [UsersService, AccountDeletionService],
  exports: [UsersService],
})
export class UsersModule {}
