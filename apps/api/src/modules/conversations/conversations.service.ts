import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../common/types/auth-user';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SendMessageDto } from './dto/send-message.dto';

/** One conversation per (order, professional), created with the first quote. */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  listMine(user: AuthUser) {
    return this.prisma.conversation.findMany({
      where: { OR: [{ clientId: user.id }, { professionalId: user.id }] },
      include: {
        order: { select: { id: true, category: { select: { name: true } }, status: true } },
        client: { select: { name: true, photoPath: true } },
        professional: { select: { user: { select: { name: true, photoPath: true } } } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
        _count: { select: { messages: { where: { readAt: null, authorId: { not: user.id } } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Newest first; opening a page marks the other side's messages as read. */
  async listMessages(user: AuthUser, id: string, query: PaginationQueryDto) {
    await this.findParticipant(user, id);
    const messages = await this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'desc' },
      skip: query.skip,
      take: query.pageSize,
    });
    await this.prisma.message.updateMany({
      where: { conversationId: id, authorId: { not: user.id }, readAt: null },
      data: { readAt: new Date() },
    });
    return Promise.all(
      messages.map(async (m) => ({ ...m, photoUrl: m.photoPath ? await this.storage.createDownloadUrl(m.photoPath) : null })),
    );
  }

  async createPhotoUploadUrl(user: AuthUser, id: string) {
    await this.findParticipant(user, id);
    return this.storage.createUploadUrl('private', `conversations/${id}/${randomUUID()}.jpg`);
  }

  async send(user: AuthUser, id: string, dto: SendMessageDto) {
    const conversation = await this.findParticipant(user, id);
    if (dto.photoPath && !dto.photoPath.startsWith(`conversations/${id}/`)) throw new BadRequestException('Invalid photo path');

    const message = await this.prisma.message.create({
      data: { conversationId: id, authorId: user.id, text: dto.text, photoPath: dto.photoPath },
    });
    const other = conversation.clientId === user.id ? conversation.professionalId : conversation.clientId;
    await this.notifications.enqueue([other], {
      type: 'message.created',
      title: 'Nova mensagem',
      body: dto.text ? dto.text.slice(0, 120) : 'Foto',
      data: { conversationId: id },
    });
    this.realtime.emitToUsers([other, user.id], 'message.created', message);
    return message;
  }

  private async findParticipant(user: AuthUser, id: string) {
    const conversation = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conversation) throw new NotFoundException('Conversation not found');
    if (conversation.clientId !== user.id && conversation.professionalId !== user.id) {
      throw new ForbiddenException('Not your conversation');
    }
    return conversation;
  }
}
