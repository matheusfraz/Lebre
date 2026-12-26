import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate } from 'class-validator';

export class SeenNotificationsDto {
  /** When the newest one on screen was created: one that arrived meanwhile stays new. */
  @ApiProperty()
  @Type(() => Date)
  @IsDate()
  until: Date;
}
