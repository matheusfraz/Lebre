import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';

export class ListReportsDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'CLOSED'], description: 'OPEN (default) or the last closed ones' })
  @IsOptional()
  @IsIn(['OPEN', 'CLOSED'])
  status?: 'OPEN' | 'CLOSED';
}

export class CloseReportDto {
  @ApiProperty({ enum: ['REVIEWED', 'DISMISSED'], description: 'REVIEWED: checked or acted on. DISMISSED: nothing wrong.' })
  @IsIn(['REVIEWED', 'DISMISSED'])
  status: 'REVIEWED' | 'DISMISSED';

  @ApiPropertyOptional({ example: 'Conversei com os dois, era um mal-entendido.' })
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  note?: string;
}
