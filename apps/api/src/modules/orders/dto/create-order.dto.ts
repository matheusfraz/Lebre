import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, Length, ValidateIf } from 'class-validator';
import { BusinessRules } from '../../../config/business-rules';
import { OrderType } from '../../../generated/prisma/enums.js';

export class CreateOrderDto {
  @ApiProperty({ enum: OrderType, description: 'OPEN: up to 5 quotes. DIRECT: one chosen professional, 4 h to answer (1 h when urgent).' })
  @IsEnum(OrderType)
  type: OrderType;

  @ApiPropertyOptional({ description: 'Required for DIRECT orders' })
  @ValidateIf((o: CreateOrderDto) => o.type === OrderType.DIRECT)
  @IsUUID('4')
  targetProfessionalId?: string;

  @ApiProperty()
  @IsUUID('4')
  categoryId: string;

  @ApiProperty()
  @IsUUID('4')
  addressId: string;

  @ApiProperty({ example: 'Trocar o chuveiro do banheiro, que parou de esquentar.' })
  @IsString()
  @Length(10, 2000)
  description: string;

  @ApiPropertyOptional({ description: 'The service must start within 24 h. One urgent order at a time per client.' })
  @IsOptional()
  @IsBoolean()
  urgent?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Paths returned by POST /orders/photos/upload-url' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(BusinessRules.MAX_ORDER_PHOTOS)
  @IsString({ each: true })
  photoPaths?: string[];
}
