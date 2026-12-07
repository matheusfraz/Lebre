import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { BusinessRules } from '../../../config/business-rules';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

export class CreateProfessionalDto {
  @ApiPropertyOptional({ example: 'Eletricista residencial há 12 anos.' })
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  description?: string;

  @ApiProperty({ description: 'Base point latitude' })
  @Type(() => Number)
  @IsLatitude()
  baseLatitude: number;

  @ApiProperty({ description: 'Base point longitude' })
  @Type(() => Number)
  @IsLongitude()
  baseLongitude: number;

  @ApiProperty({ example: 'Leopoldina' })
  @IsString()
  @Length(2, 80)
  city: string;

  @ApiProperty({ example: 15, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  radiusKm: number;

  @ApiProperty({ type: [String], description: `Category ids this professional serves, at most ${BusinessRules.MAX_CATEGORIES_PER_PROFESSIONAL}` })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BusinessRules.MAX_CATEGORIES_PER_PROFESSIONAL)
  @IsUUID('4', { each: true })
  categoryIds: string[];
}
