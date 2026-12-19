import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';

/** Sent by the app right after a Sign in with Apple accepted by Supabase. */
export class AppleSignInDto {
  @ApiProperty({ description: "Apple's one-time authorization code from this sign-in (valid 5 minutes)" })
  @IsString()
  @Length(1, 2048)
  authorizationCode: string;

  @ApiPropertyOptional({ example: 'Ana', description: 'Apple gives the name only on the first sign-in' })
  @IsOptional()
  @IsString()
  @Length(0, 40)
  givenName?: string | null;

  @ApiPropertyOptional({ example: 'Souza' })
  @IsOptional()
  @IsString()
  @Length(0, 40)
  familyName?: string | null;
}
