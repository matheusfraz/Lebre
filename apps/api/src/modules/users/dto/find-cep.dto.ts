import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

/** A street found by the phone's location, to look its CEP up. */
export class FindCepDto {
  @ApiProperty({ example: 'MG' })
  @Matches(/^[A-Za-z]{2}$/)
  state: string;

  @ApiProperty({ example: 'Leopoldina' })
  @IsString()
  @Length(3, 60)
  city: string;

  @ApiProperty({ example: 'Rua Barão de Cotegipe' })
  @IsString()
  @Length(3, 120)
  street: string;

  @ApiPropertyOptional({ example: 120, description: 'Picks the CEP when the street has one per range of numbers' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999999)
  number?: number;
}
