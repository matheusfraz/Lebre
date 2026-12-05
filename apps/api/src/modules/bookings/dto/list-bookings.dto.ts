import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { BookingStatus } from '../../../generated/prisma/enums.js';

export class ListBookingsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['client', 'professional'], default: 'client' })
  @IsOptional()
  @IsIn(['client', 'professional'])
  as: 'client' | 'professional' = 'client';

  @ApiPropertyOptional({ enum: BookingStatus })
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;
}
