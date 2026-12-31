import { ConflictException, Injectable } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import type { SendFeedbackDto } from './dto/send-feedback.dto';

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  /** `nextAt`: when the person can send another one, null when they can now. */
  async mine(userId: string): Promise<{ nextAt: Date | null }> {
    return { nextAt: await this.nextAt(this.prisma, userId) };
  }

  async send(userId: string, { stars, comment }: SendFeedbackDto): Promise<{ sent: true }> {
    await this.prisma.$transaction(async (tx) => {
      // One at a time per person, so two sent together do not both pass.
      await RowLocks.client(tx, userId);
      if (await this.nextAt(tx, userId))
        throw new ConflictException({
          message: 'Você já enviou um feedback nas últimas 24 horas. Tente de novo mais tarde.',
          code: 'feedback_too_soon',
        });
      await tx.feedback.create({ data: { userId, stars, comment: comment?.trim() || null } });
    });
    return { sent: true };
  }

  private async nextAt(db: Tx, userId: string): Promise<Date | null> {
    const last = await db.feedback.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    const next = last && new Date(last.createdAt.getTime() + BusinessRules.FEEDBACK_EVERY_MS);
    return next && next > new Date() ? next : null;
  }
}
