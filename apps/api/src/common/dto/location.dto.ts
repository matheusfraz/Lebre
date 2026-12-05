import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude } from 'class-validator';

export class LocationDto {
  @ApiProperty({ example: -21.5297 })
  @Type(() => Number)
  @IsLatitude()
  latitude: number;

  @ApiProperty({ example: -42.6432 })
  @Type(() => Number)
  @IsLongitude()
  longitude: number;
}
