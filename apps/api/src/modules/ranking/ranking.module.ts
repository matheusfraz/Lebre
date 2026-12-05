import { Module } from '@nestjs/common';
import { RankingService } from './ranking.service';

/** No routes: the ranking is used by orders, professionals (search) and the scheduler. */
@Module({
  providers: [RankingService],
  exports: [RankingService],
})
export class RankingModule {}
