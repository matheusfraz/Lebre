import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

const SHOW = ['current', 'suspended', 'banned', 'history'] as const;

export class ListSanctionsDto {
  @ApiPropertyOptional({
    enum: SHOW,
    description: 'current (default): suspended or banned now. history: warnings, and what ended or was undone.',
  })
  @IsOptional()
  @IsIn(SHOW)
  show?: (typeof SHOW)[number];
}
