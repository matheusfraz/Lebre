import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module';
import { RankingModule } from '../ranking/ranking.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [RankingModule, ConversationsModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
