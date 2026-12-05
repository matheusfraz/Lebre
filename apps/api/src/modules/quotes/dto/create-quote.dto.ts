import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsOptional, IsString, Length, Max, Min, MinDate } from 'class-validator';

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

  @ApiProperty({ example: '2026-12-10T09:00:00-03:00' })
  @Type(() => Date)
  @IsDate()
  @MinDate(() => new Date())
  proposedStartDate: Date;
}
