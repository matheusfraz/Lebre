import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class DeclineOrderDto {
  @ApiProperty({ example: 'Estou com a agenda cheia esta semana', description: 'Kept in the chat with the client' })
  @IsString()
  @Length(3, 300)
  reason!: string;
}
