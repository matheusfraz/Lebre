import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class CancelBookingDto {
  @ApiProperty({ example: 'Precisei viajar de última hora', description: 'Shown to the other side and kept in the history' })
  @IsString()
  @Length(3, 300)
  reason: string;
}
