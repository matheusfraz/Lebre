import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateNotificationPreferencesDto {
  @ApiProperty({ description: 'Receive pushes about new orders nearby' })
  @IsBoolean()
  notifyNewOrders: boolean;
}
