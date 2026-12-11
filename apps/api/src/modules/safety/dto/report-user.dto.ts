import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const REPORT_REASONS = ['HARASSMENT', 'SCAM', 'FAKE_PROFILE', 'SPAM', 'OTHER'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export class ReportUserDto {
  @ApiProperty({ enum: REPORT_REASONS, description: 'Assédio, golpe, perfil falso, spam or outro.' })
  @IsIn(REPORT_REASONS)
  reason: ReportReason;

  @ApiPropertyOptional({ maxLength: 1000, description: 'What happened, in the reporter’s words.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;

  @ApiPropertyOptional({ description: 'Also block the person (the app checks it by default).' })
  @IsOptional()
  @IsBoolean()
  block?: boolean;
}
