import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class ListUsersDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: '2026-12-20',
    description: 'Only accounts created on this day (Brasília time), as the dashboard chart counts them',
  })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  day?: string;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'Only accounts created on this day or later (Brasília time)' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Only accounts created on this day or earlier (Brasília time)' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  to?: string;

  @ApiPropertyOptional({ example: 'joao', description: 'Part of the name or of the e-mail, accents and case aside' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({
    enum: ['all', 'professional', 'client'],
    description: 'professional: has a professional profile. client: only a client.',
  })
  @IsOptional()
  @IsIn(['all', 'professional', 'client'])
  type?: 'all' | 'professional' | 'client';

  @ApiPropertyOptional({ enum: ['any', 'sanctioned'], description: 'sanctioned: only the accounts suspended or banned now' })
  @IsOptional()
  @IsIn(['any', 'sanctioned'])
  standing?: 'any' | 'sanctioned';
}
