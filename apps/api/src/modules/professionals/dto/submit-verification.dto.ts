import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class SubmitVerificationDto {
  @ApiProperty({ example: '123.456.789-09' })
  @Matches(/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/)
  cpf: string;

  @ApiProperty({ example: '1990-05-21', description: 'Birth date (YYYY-MM-DD). Must be 18 or older.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  birthDate: string;

  @ApiProperty({ description: 'Private storage path of the document front photo' })
  @IsString()
  documentFrontPath: string;

  @ApiProperty({ description: 'Private storage path of the document back photo' })
  @IsString()
  documentBackPath: string;

  @ApiProperty({ description: 'Private storage path of the selfie holding the document' })
  @IsString()
  selfiePath: string;
}
