import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateProfessionalDto } from './create-professional.dto';

export class UpdateProfessionalDto extends PartialType(OmitType(CreateProfessionalDto, ['categoryIds'] as const)) {
  @ApiPropertyOptional({ description: 'Temporarily stop receiving new orders' })
  @IsOptional()
  @IsBoolean()
  onLeave?: boolean;
}
