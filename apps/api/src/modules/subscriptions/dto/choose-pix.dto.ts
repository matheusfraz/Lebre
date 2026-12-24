import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';

/** Paying the subscription by Pix: only the CPF, and only while the profile has none. */
export class ChoosePixDto {
  @ApiPropertyOptional({
    description: "The professional's CPF. Required while the profile has none (see GET /subscriptions/me, cpfOnFile)",
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value))
  @Matches(/^\d{11}$/, { message: 'cpf must have 11 digits' })
  cpf?: string;
}
