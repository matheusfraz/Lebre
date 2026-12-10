import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

export class SearchProfessionalsDto {
  @ApiProperty()
  @IsUUID('4')
  categoryId: string;

  @ApiProperty({ example: 'Leopoldina', description: 'City of the address the client picked on the home screen' })
  @IsString()
  @Length(2, 80)
  city: string;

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
