import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { Plan } from '../../../generated/prisma/enums.js';

export class ChangePlanDto {
  @ApiProperty({ enum: Plan, description: 'STANDARD: 3 simultaneous jobs. PLUS: 6.' })
  @IsEnum(Plan)
  plan: Plan;
}
