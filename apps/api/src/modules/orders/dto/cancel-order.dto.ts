import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';

export class CancelOrderDto {
  @ApiPropertyOptional({ example: 'Resolvi de outro jeito', description: 'Kept in the chat with the professionals of the order' })
  @IsOptional()
  @IsString()
  @Length(3, 300)
  reason?: string;
}
