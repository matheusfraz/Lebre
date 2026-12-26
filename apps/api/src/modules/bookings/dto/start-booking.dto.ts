import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class StartBookingDto {
  @ApiProperty({ example: '4827', description: 'The 4 digits the client sees on the service.' })
  @Matches(/^\d{4}$/, { message: 'O código tem 4 números.' })
  code: string;
}
