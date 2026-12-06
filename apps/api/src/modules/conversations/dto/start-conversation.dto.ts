import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class StartConversationDto {
  @ApiProperty({ description: 'Professional the client wants to talk to' })
  @IsUUID('4')
  professionalId: string;
}
