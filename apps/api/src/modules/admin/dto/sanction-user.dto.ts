import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Length, ValidateIf } from 'class-validator';
import { BusinessRules } from '../../../config/business-rules';

export class SanctionUserDto {
  @ApiProperty({ enum: ['WARNING', 'SUSPENSION', 'BAN'] })
  @IsIn(['WARNING', 'SUSPENSION', 'BAN'])
  kind: 'WARNING' | 'SUSPENSION' | 'BAN';

  @ApiPropertyOptional({ enum: BusinessRules.SUSPENSION_DAYS, description: 'Required for a suspension' })
  @ValidateIf((o: SanctionUserDto) => o.kind === 'SUSPENSION')
  @IsIn(BusinessRules.SUSPENSION_DAYS)
  days?: (typeof BusinessRules.SUSPENSION_DAYS)[number];

  @ApiProperty({ description: 'The person reads it, as written' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(5, 500)
  reason: string;

  @ApiPropertyOptional({ description: 'The report it comes from. If still open, it is closed as reviewed.' })
  @IsOptional()
  @IsUUID()
  reportId?: string;
}
