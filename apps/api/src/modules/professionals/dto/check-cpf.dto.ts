import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class CheckCpfDto {
  @ApiProperty({ example: '123.456.789-09' })
  @Matches(/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/)
  cpf: string;
}
