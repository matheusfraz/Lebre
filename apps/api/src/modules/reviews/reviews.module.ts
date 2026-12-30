import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { RankingModule } from '../ranking/ranking.module';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [BookingsModule, RankingModule],
  controllers: [ReviewsController],
  providers: [ReviewsService],
})
export class ReviewsModule {}
