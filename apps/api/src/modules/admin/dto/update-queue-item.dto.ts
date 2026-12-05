import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { AdminQueueStatus } from '../../../generated/prisma/enums.js';

export class UpdateQueueItemDto {
  @ApiPropertyOptional({ enum: AdminQueueStatus })
  @IsOptional()
  @IsEnum(AdminQueueStatus)
  status?: AdminQueueStatus;

  @ApiPropertyOptional({ example: 'Liguei para o João, vai enviar orçamento hoje.' })
  @IsOptional()
  @IsString()
  @Length(0, 2000)
  notes?: string;
}
