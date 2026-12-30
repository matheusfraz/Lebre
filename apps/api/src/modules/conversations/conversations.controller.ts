import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { NotWhileSuspended } from '../sanctions/not-while-suspended.decorator';
import { ConversationsService } from './conversations.service';
import { SendMessageDto } from './dto/send-message.dto';
import { StartConversationDto } from './dto/start-conversation.dto';

@ApiTags('conversations')
@ApiBearerAuth()
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.conversations.listMine(user);
  }

  /** Open the chat with a professional from their profile (no order needed). */
  @Post()
  @NotWhileSuspended()
  @RateLimit(BusinessRules.RATE_LIMITS.START_CONVERSATION)
  start(@CurrentUser() user: AuthUser, @Body() dto: StartConversationDto) {
    return this.conversations.start(user, dto.professionalId);
  }

  @Get(':id/messages')
  messages(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: PaginationQueryDto) {
    return this.conversations.listMessages(user, id, query);
  }

  @Post(':id/messages')
  @RateLimit(BusinessRules.RATE_LIMITS.SEND_MESSAGE)
  send(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    return this.conversations.send(user, id, dto);
  }

  @Post(':id/photos/upload-url')
  @RateLimit(BusinessRules.RATE_LIMITS.UPLOAD_URL)
  photoUploadUrl(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.createPhotoUploadUrl(user, id);
  }
}
