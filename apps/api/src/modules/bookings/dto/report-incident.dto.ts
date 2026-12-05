import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { IncidentType } from '../../../generated/prisma/enums.js';

export class ReportIncidentDto {
  @ApiProperty({ enum: IncidentType, description: 'NO_SHOW: the professional did not come. LATE: came late.' })
  @IsEnum(IncidentType)
  type: IncidentType;
}
