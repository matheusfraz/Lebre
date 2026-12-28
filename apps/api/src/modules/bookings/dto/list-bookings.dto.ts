import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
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

  /** Only the services with this person, on the other side: the ones listed in the chat with them. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  withUserId?: string;
}
