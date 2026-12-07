import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { LocationDto } from '../../../common/dto/location.dto';

/**
 * The street, neighborhood and city come from the CEP, so nobody types a city.
 * Street and neighborhood are sent only for a CEP that covers a whole city (it has neither).
 */
export class CreateAddressDto extends LocationDto {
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
