import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { BusinessRules } from '../../../config/business-rules';

export class SearchByNameDto {
  @ApiProperty({ example: 'joão', description: 'Part of the professional name, accents and case aside' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value))
  @IsString()
  @Length(BusinessRules.NAME_SEARCH.MIN_CHARS, 60)
  q: string;
}
