import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsOptional, IsString, Length, Matches } from 'class-validator';

/**
 * The street, neighborhood and city come from the CEP, so nobody types a city.
 * Street and neighborhood are sent only for a CEP that covers a whole city (it has neither).
 */
export class CreateAddressDto {
  @ApiPropertyOptional({
    example: -21.5297,
    description:
      "Where the phone found the address. Optional: without it, or when it falls outside the CEP's city, the city's center is used",
  })
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional({ example: -42.6432 })
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional({ example: 'Casa', description: 'Optional classification; the address is named by its street and number' })
  @IsOptional()
  @IsString()
  @Length(1, 30)
  label?: string | null;

  @ApiProperty({ example: '36700-000' })
  @Matches(/^\d{5}-?\d{3}$/)
  zipCode: string;

  @ApiProperty({ example: '120', description: 'House or building number, or "S/N"' })
  @IsString()
  @Length(1, 10)
  number: string;

  @ApiPropertyOptional({ example: 'Apto 31' })
  @IsOptional()
  @IsString()
  @Length(1, 60)
  complement?: string;

  @ApiPropertyOptional({ example: 'Rua das Flores', description: 'Only for a CEP without a street' })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  street?: string;

  @ApiPropertyOptional({ example: 'Centro', description: 'Only for a CEP without a neighborhood' })
  @IsOptional()
  @IsString()
  @Length(2, 80)
  neighborhood?: string;
}
