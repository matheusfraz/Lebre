import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDate,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  MinDate,
} from 'class-validator';
import { BusinessRules } from '../../../config/business-rules';

export class CreateQuoteDto {
  @ApiProperty({ example: 35000, description: 'Amount in cents (R$ 350,00)' })
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(10_000_000)
  amountCents: number;

  @ApiPropertyOptional({ example: 'Levo o material. Consigo ir amanhã de manhã.' })
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  message?: string;

  @ApiProperty({
    type: [String],
    example: ['2026-12-10T09:00:00-03:00', '2026-12-10T14:00:00-03:00'],
    description: 'Days and hours the professional can go, none twice. The client picks one.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BusinessRules.MAX_STARTS_PER_QUOTE)
  @Type(() => Date)
  @IsDate({ each: true })
  @MinDate(() => new Date(), { each: true })
  @ArrayUnique((start: Date) => start?.getTime?.())
  starts: Date[];
}
