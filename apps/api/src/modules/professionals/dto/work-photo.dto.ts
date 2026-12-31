import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { BusinessRules } from '../../../config/business-rules';

export class SetWorkPhotoCaptionDto {
  @ApiPropertyOptional({ maxLength: BusinessRules.WORK_PHOTO_CAPTION_MAX, description: 'What was done. Empty takes the caption out.' })
  @IsOptional()
  @IsString()
  @MaxLength(BusinessRules.WORK_PHOTO_CAPTION_MAX)
  caption?: string;
}

export class AddWorkPhotoDto extends SetWorkPhotoCaptionDto {
  @ApiProperty({ description: 'Path returned by POST /professionals/me/work-photos/upload-url' })
  @IsString()
  photoPath: string;

  @ApiProperty({ description: 'The small copy the profile shows, sent with another link from the same route.' })
  @IsString()
  thumbPath: string;
}
