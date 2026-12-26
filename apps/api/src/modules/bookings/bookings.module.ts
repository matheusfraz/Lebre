import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module';
import { ProfessionalsModule } from '../professionals/professionals.module';
import { RankingModule } from '../ranking/ranking.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { NoShowsService } from './no-shows.service';

@Module({
  imports: [ProfessionalsModule, RankingModule, ConversationsModule],
  controllers: [BookingsController],
  providers: [BookingsService, NoShowsService],
  exports: [BookingsService, NoShowsService],
})
export class BookingsModule {}
