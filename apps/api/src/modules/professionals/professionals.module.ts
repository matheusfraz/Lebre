import { Module } from '@nestjs/common';
import { CitiesModule } from '../cities/cities.module';
import { CapacityService } from './capacity.service';
import { ProfessionalsController } from './professionals.controller';
import { ProfessionalsService } from './professionals.service';

@Module({
  imports: [CitiesModule],
  controllers: [ProfessionalsController],
  providers: [ProfessionalsService, CapacityService],
  exports: [ProfessionalsService, CapacityService],
})
export class ProfessionalsModule {}
