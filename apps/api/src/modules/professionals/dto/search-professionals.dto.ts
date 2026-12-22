import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive, IsUUID, Max, Min } from 'class-validator';

export class SearchProfessionalsDto {
  @ApiProperty()
  @IsUUID('4')
  categoryId: string;

  @ApiProperty({ example: 3138401, description: 'City (id from GET /cities) of the address the client picked on the home screen' })
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  cityId: number;

  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiProperty({ required: false, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize = 20;
}
