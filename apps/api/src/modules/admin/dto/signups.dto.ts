import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export const SIGNUP_RANGES = ['7d', '30d', '12m', 'all'] as const;
export type SignupRange = (typeof SIGNUP_RANGES)[number];

export class SignupsDto {
  @ApiPropertyOptional({
    enum: SIGNUP_RANGES,
    description: '7d and 30d: a bar per day. 12m: per month. all: per month, or per year after 24 months.',
  })
  @IsOptional()
  @IsIn(SIGNUP_RANGES)
  range?: SignupRange;
}
