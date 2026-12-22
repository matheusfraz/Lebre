import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessRules } from '../../../config/business-rules';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsPositive, IsString, IsUUID, Length } from 'class-validator';

export class CreateProfessionalDto {
  @ApiPropertyOptional({ example: 'Eletricista residencial há 12 anos.' })
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  description?: string;

  @ApiProperty({ example: 3138401, description: 'The city served, any city in Brazil: its id (IBGE code) from GET /cities' })
  @IsInt()
  @IsPositive()
  cityId: number;

  @ApiProperty({
    type: [String],
    description: `Category ids this professional serves, at most ${BusinessRules.MAX_CATEGORIES_PER_PROFESSIONAL}`,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BusinessRules.MAX_CATEGORIES_PER_PROFESSIONAL)
  @IsUUID('4', { each: true })
  categoryIds: string[];
}
