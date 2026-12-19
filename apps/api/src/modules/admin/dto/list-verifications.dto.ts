import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export class ListVerificationsDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'REVIEWED'], description: 'PENDING (default) or the last reviewed ones' })
  @IsOptional()
  @IsIn(['PENDING', 'REVIEWED'])
  status?: 'PENDING' | 'REVIEWED';
}
