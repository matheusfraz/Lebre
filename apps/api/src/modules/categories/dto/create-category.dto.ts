import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Elétrica' })
  @IsString()
  @Length(2, 50)
  name: string;

  @ApiProperty({ example: 'eletrica' })
  @Matches(/^[a-z0-9-]+$/)
  slug: string;

  @ApiPropertyOptional({ example: 'zap' })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({ description: 'Related category ids, used for suggestions when an order gets no quotes' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  relatedCategoryIds?: string[];
}
