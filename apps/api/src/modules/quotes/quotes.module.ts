import { Module } from '@nestjs/common';
import { ProfessionalsModule } from '../professionals/professionals.module';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';

@Module({
  imports: [ProfessionalsModule],
  controllers: [QuotesController],
  providers: [QuotesService],
})
export class QuotesModule {}
