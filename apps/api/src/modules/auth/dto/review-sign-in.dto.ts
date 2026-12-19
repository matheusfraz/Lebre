import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class ReviewSignInDto {
  @ApiProperty({ example: 'revisao@exemplo.com' })
  @IsString()
  @Length(3, 254)
  email: string;

  @ApiProperty({ example: '123456', description: 'Typed in the app where the e-mail code goes' })
  @Matches(/^\d{6}$/)
  code: string;
}
