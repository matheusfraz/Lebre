import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { LocationDto } from '../../../common/dto/location.dto';

export class CreateAddressDto extends LocationDto {
  @ApiProperty({ example: 'Casa' })
  @IsString()
  @Length(1, 30)
  label: string;

  @ApiProperty({ example: 'Rua das Flores, 120' })
  @IsString()
  @Length(3, 200)
  text: string;

  @ApiProperty({ example: 'Centro' })
  @IsString()
  @Length(2, 80)
  neighborhood: string;

  @ApiProperty({ example: 'Leopoldina' })
  @IsString()
  @Length(2, 80)
  city: string;

  @ApiPropertyOptional({ example: '36700-000' })
  @IsOptional()
  @Matches(/^\d{5}-?\d{3}$/)
  zipCode?: string;
}
