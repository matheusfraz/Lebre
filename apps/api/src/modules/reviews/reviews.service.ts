import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { BookingsService } from '../bookings/bookings.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { clientRatingOf, reviewAuthor, reviewAuthorSelect } from './ratings';
import { reviewUntil, visibleReview } from './review-window';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly bookings: BookingsService,
  ) {}

  /**
   * One review per side, from the moment the professional finishes the service until 7 days after it is completed. The
   * client rates the professional (stars and an optional comment), and that also completes a service still waiting for
   * them; the professional rates the client with stars only. Both show at once, except the professional's while the client
   * has not answered: it waits for the service to be completed, so nobody answers a bad rating with another.
   */
  async create(user: AuthUser, bookingId: string, dto: CreateReviewDto) {
    const found = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!found) throw new NotFoundException('Booking not found');
    if (found.clientId !== user.id && found.professionalId !== user.id) throw new ForbiddenException('Not your booking');
    const byClient = found.clientId === user.id;
    if (!byClient && dto.comment?.trim()) throw new BadRequestException('Clients are rated with stars only');

    return this.bookings.change(found, null, async (tx, booking) => {
      const until = reviewUntil(booking);
      if (!until) throw new BadRequestException('A avaliação abre depois que o serviço for concluído.');
      if (booking.status === 'COMPLETED' && until <= new Date()) throw new BadRequestException('O prazo para avaliar este serviço acabou.');
      // Nobody rates an account that was deleted: the rating would describe no one.
      const target = byClient ? booking.professionalId : booking.clientId;
      if (await tx.user.count({ where: { id: target, deletedAt: { not: null } } })) throw new ConflictException('Esta conta foi excluída.');
      if (await tx.review.count({ where: { bookingId, authorId: user.id } })) throw new ConflictException('Você já avaliou este serviço.');

      if (byClient && booking.status === 'SCHEDULED') await this.bookings.finish(booking, tx, dto.stars);
      // One kept until the service is completed is told then, with the end of the service.
      else if (booking.status === 'COMPLETED') await this.bookings.notifyReview(booking, user.id, dto.stars, tx);
      return tx.review.create({
        data: {
          bookingId,
          authorId: user.id,
          targetId: target,
          about: byClient ? 'PROFESSIONAL' : 'CLIENT',
          stars: dto.stars,
          comment: byClient ? dto.comment?.trim() || null : null,
          revealAt: byClient || booking.status === 'COMPLETED' ? new Date() : null,
        },
      });
    });
  }

  /** Public reviews of a professional's work. */
  async listForUser(targetId: string, query: PaginationQueryDto) {
    const reviews = await this.prisma.review.findMany({
      where: { targetId, about: 'PROFESSIONAL', ...visibleReview() },
      orderBy: { createdAt: 'desc' },
      skip: query.skip,
      take: query.pageSize,
      select: { id: true, stars: true, comment: true, createdAt: true, author: { select: reviewAuthorSelect } },
    });
    return reviews.map((r) => ({ ...r, author: reviewAuthor(this.storage, r.author) }));
  }

  /** Average and count of the stars a client received, as shown to professionals. */
  clientRatingOf(clientId: string) {
    return clientRatingOf(this.prisma, clientId);
  }
}
