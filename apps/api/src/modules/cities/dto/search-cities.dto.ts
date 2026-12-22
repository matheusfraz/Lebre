import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class SearchCitiesDto {
  @ApiProperty({ example: 'leopol', description: 'Part of the name, optionally followed by the state ("leopoldina mg")' })
  @IsString()
  @Length(1, 80)
  q: string;
}
