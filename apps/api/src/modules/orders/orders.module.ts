import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module';
import { RankingModule } from '../ranking/ranking.module';
import { OpenWorkService } from './open-work.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [RankingModule, ConversationsModule],
  controllers: [OrdersController],
  providers: [OrdersService, OpenWorkService],
  exports: [OrdersService, OpenWorkService],
})
export class OrdersModule {}
