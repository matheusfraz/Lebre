import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Ana Souza' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value))
  @IsString()
  @Length(2, 80)
  name?: string;

  /** The e-mail is the sign-in and comes from Supabase Auth, so it is not changed here. */
  @ApiPropertyOptional({ example: '(32) 99999-0000', description: 'Brazilian mobile number with area code; saved as +55…' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? toBrazilianPhone(value) : value))
  @IsString()
  @Matches(/^\+55[1-9]{2}9\d{8}$/, { message: 'phone must be a Brazilian mobile number with area code' })
  phone?: string;

  @ApiPropertyOptional({ description: 'Storage path returned by POST /users/me/photo/upload-url' })
  @IsOptional()
  @IsString()
  photoPath?: string;
}

/** "(32) 99999-0000", "32999990000" or "+55 32 99999-0000" to "+5532999990000". */
function toBrazilianPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  return `+${digits.length > 11 && digits.startsWith('55') ? digits : `55${digits}`}`;
}
