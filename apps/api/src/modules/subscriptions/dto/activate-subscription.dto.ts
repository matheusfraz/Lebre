import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { isValidCardNumber } from '../card';

const digitsOnly = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value);

@ValidatorConstraint({ name: 'cardNumber' })
class CardNumberCheck implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && isValidCardNumber(value);
  }
  defaultMessage() {
    return 'number is not a valid card number';
  }
}

/**
 * Card registration. The card goes from here straight to Asaas in the same request: Lebre never stores
 * it, logs it or sends it back. Validation messages name the field only, never the value.
 */
export class ActivateSubscriptionDto {
  @ApiProperty({ description: 'Card number, digits only (spaces are removed)' })
  @Transform(digitsOnly)
  @IsString()
  @Validate(CardNumberCheck)
  number: string;

  @ApiProperty({ example: 8, minimum: 1, maximum: 12 })
  @IsInt()
  @Min(1)
  @Max(12)
  expiryMonth: number;

  @ApiProperty({ example: 2030, description: 'Four digits' })
  @IsInt()
  @Min(2000)
  @Max(2100)
  expiryYear: number;

  @ApiProperty({ description: 'Security code, 3 or 4 digits' })
  @IsString()
  @Matches(/^\d{3,4}$/, { message: 'ccv must have 3 or 4 digits' })
  ccv: string;

  @ApiProperty({ description: 'Name printed on the card' })
  @IsString()
  @Length(2, 100)
  holderName: string;

  @ApiPropertyOptional({
    description: "The professional's CPF. Required while the profile has none (see GET /subscriptions/me, cpfOnFile)",
  })
  @IsOptional()
  @Transform(digitsOnly)
  @Matches(/^\d{11}$/, { message: 'cpf must have 11 digits' })
  cpf?: string;

  @ApiPropertyOptional({ description: "CPF of the card holder, when the card is someone else's. Defaults to the professional's CPF" })
  @IsOptional()
  @Transform(digitsOnly)
  @Matches(/^\d{11}$/, { message: 'holderCpf must have 11 digits' })
  holderCpf?: string;

  @ApiPropertyOptional({ description: 'Puts this card in place of the one registered. Without it, a second registration is refused' })
  @IsOptional()
  @IsBoolean()
  replace?: boolean;
}
