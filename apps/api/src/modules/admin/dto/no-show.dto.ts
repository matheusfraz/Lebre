import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';

export class ListNoShowsDto {
  @ApiPropertyOptional({
    enum: ['OPEN', 'CLOSED'],
    description: 'OPEN (default): contested, waiting for a decision. CLOSED: the last decided ones.',
  })
  @IsOptional()
  @IsIn(['OPEN', 'CLOSED'])
  status?: 'OPEN' | 'CLOSED';
}

export class DecideNoShowDto {
  @ApiProperty({ enum: ['CONFIRMED', 'DISMISSED'], description: 'CONFIRMED: they did not go, it counts. DISMISSED: they went.' })
  @IsIn(['CONFIRMED', 'DISMISSED'])
  status: 'CONFIRMED' | 'DISMISSED';

  @ApiPropertyOptional({ example: 'Na conversa, a cliente agradece pelo serviço.' })
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  note?: string;
}
