import { Module } from '@nestjs/common';
import { CapacityService } from './capacity.service';
import { ProfessionalsController } from './professionals.controller';
import { ProfessionalsService } from './professionals.service';

@Module({
  controllers: [ProfessionalsController],
  providers: [ProfessionalsService, CapacityService],
  exports: [ProfessionalsService, CapacityService],
})
export class ProfessionalsModule {}
