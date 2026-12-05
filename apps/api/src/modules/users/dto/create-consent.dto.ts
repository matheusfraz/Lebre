import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Length } from 'class-validator';

export class CreateConsentDto {
  @ApiProperty({ enum: ['terms', 'privacy', 'marketing'] })
  @IsIn(['terms', 'privacy', 'marketing'])
  document: 'terms' | 'privacy' | 'marketing';

  @ApiProperty({ example: '2026-12-01' })
  @IsString()
  @Length(1, 20)
  version: string;
}
