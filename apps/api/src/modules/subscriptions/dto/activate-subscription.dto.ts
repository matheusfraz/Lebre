import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';

export class ActivateSubscriptionDto {
  @ApiProperty({ description: 'Card token created by Asaas tokenization. Card numbers never reach the API.' })
  @IsString()
  @Length(10, 200)
  creditCardToken: string;

  @ApiPropertyOptional({ description: 'Name on the billing account; defaults to the profile name' })
  @IsOptional()
  @IsString()
  @Length(2, 100)
  holderName?: string;
}
