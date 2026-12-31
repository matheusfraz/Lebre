import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { BusinessRules } from '../../../config/business-rules';

export const REPORT_REASONS = ['HARASSMENT', 'SCAM', 'FAKE_PROFILE', 'SPAM', 'WORK_PHOTO', 'OTHER'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** More about an open report: a text, images or both. */
export class AddToReportDto {
  @ApiPropertyOptional({ maxLength: 1000, description: 'What happened, in the reporter’s words.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;

  @ApiPropertyOptional({ type: [String], description: 'Paths returned by POST /users/me/report-photos/upload-url' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(BusinessRules.MAX_REPORT_PHOTOS)
  @IsString({ each: true })
  photoPaths?: string[];
}

export class ReportUserDto extends AddToReportDto {
  @ApiProperty({ enum: REPORT_REASONS, description: 'Assédio, golpe, perfil falso, spam, foto de trabalho or outro.' })
  @IsIn(REPORT_REASONS)
  reason: ReportReason;

  @ApiPropertyOptional({
    description: 'The work photo of that person the report is about. Goes with the reason WORK_PHOTO, and only with it.',
  })
  @ValidateIf((dto: ReportUserDto) => dto.reason === 'WORK_PHOTO' || dto.workPhotoId !== undefined)
  @IsUUID()
  workPhotoId?: string;

  @ApiPropertyOptional({ description: 'Also block the person (the app checks it by default).' })
  @IsOptional()
  @IsBoolean()
  block?: boolean;
}
