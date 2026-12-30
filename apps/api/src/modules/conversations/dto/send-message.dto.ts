import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, ValidateIf } from 'class-validator';

export class SendMessageDto {
  @ApiPropertyOptional({ example: 'Pode ser amanhã às 9h?' })
  // With a photo the text is optional, never longer.
  @ValidateIf((o: SendMessageDto) => !o.photoPath || !!o.text)
  @IsString()
  @Length(1, 2000)
  text?: string;

  @ApiPropertyOptional({ description: 'Path returned by POST /conversations/:id/photos/upload-url' })
  @IsOptional()
  @IsString()
  photoPath?: string;
}
