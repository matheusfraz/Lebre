import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module';
import { ProfessionalsModule } from '../professionals/professionals.module';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';

@Module({
  imports: [ProfessionalsModule, ConversationsModule],
  controllers: [QuotesController],
  providers: [QuotesService],
})
export class QuotesModule {}
