import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { Store } from '../../../generated/prisma/enums.js';

/** A purchase made in the phone's store. It only names the purchase: its state is asked to the store. */
export class StorePurchaseDto {
  @ApiProperty({ enum: Store })
  @IsIn(Object.values(Store))
  store: Store;

  @ApiProperty({ description: 'App Store: the signed transaction (JWS). Google Play: the purchase token.' })
  @IsString()
  @Length(10, 20_000)
  token: string;

  @ApiPropertyOptional({ description: 'Google Play: the product bought' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  productId?: string;
}
