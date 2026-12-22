import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BusinessRules } from '../../config/business-rules';
import { CitiesService } from './cities.service';
import { SearchCitiesDto } from './dto/search-cities.dto';

@ApiTags('cities')
@ApiBearerAuth()
@Controller('cities')
export class CitiesController {
  constructor(private readonly cities: CitiesService) {}

  /** Search as the user types, for "Em qual cidade você atende?". */
  @Get()
  @RateLimit(BusinessRules.RATE_LIMITS.NAME_SEARCH)
  search(@Query() query: SearchCitiesDto) {
    return this.cities.search(query.q);
  }
}
