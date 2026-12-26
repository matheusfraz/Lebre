import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate } from 'class-validator';

export class AcceptQuoteDto {
  @ApiProperty({ example: '2026-12-10T09:00:00-03:00', description: 'The day and hour picked, one of those in the quote' })
  @Type(() => Date)
  @IsDate()
  start: Date;
}
