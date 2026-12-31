import { Module } from '@nestjs/common';
import { CitiesModule } from '../cities/cities.module';
import { CapacityService } from './capacity.service';
import { ProfessionalsController } from './professionals.controller';
import { ProfessionalsService } from './professionals.service';
import { WorkPhotosService } from './work-photos.service';

@Module({
  imports: [CitiesModule],
  controllers: [ProfessionalsController],
  providers: [ProfessionalsService, WorkPhotosService, CapacityService],
  exports: [ProfessionalsService, WorkPhotosService, CapacityService],
})
export class ProfessionalsModule {}
