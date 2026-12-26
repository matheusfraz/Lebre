import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService } from '../../database/prisma.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { isUniqueViolation } from '../../database/prisma-errors';
import { RowLocks } from '../../database/row-locks';
import type { Booking, Incident } from '../../generated/prisma/client.js';
import { CreateReviewDto } from './dto/create-review.dto';

/** Reviews anyone can see: both sides reviewed, or the review window ended. */
export const visibleReview = () => ({ revealAt: { lte: new Date() } });

/**
 * End of the window to review a booking: 7 days after the job was completed, the client cancelled it, or the admin
 * decided that a no-show the professional contested did not happen.
 */
export function reviewWindowEnd(
  booking: Pick<Booking, 'status' | 'completedAt' | 'cancelledAt'>,
  noShow?: Pick<Incident, 'status' | 'reviewedAt'> | null,
): Date | null {
  const opened = {
    SCHEDULED: null,
    COMPLETED: booking.completedAt,
    CANCELLED: booking.cancelledAt,
    NO_SHOW: noShow?.status === 'DISMISSED' ? noShow.reviewedAt : null,
  }[booking.status];
  return opened ? new Date(opened.getTime() + BusinessRules.REVIEW_WINDOW_MS) : null;
}

/**
 * Client average shown to professionals, from the stars professionals gave them. Below the minimum
 * number of ratings the average is null and the app shows "Novo no Lebre", so one bad rating does not mark anyone.
 */
export function clientRating(stars: { avg: number | null; count: number }) {
  return { average: stars.count >= BusinessRules.CLIENT_RATING_MIN_REVIEWS ? stars.avg : null, count: stars.count };
}

/**
 * The author of a review as lists show it. Tapping them opens their profile: the professional profile
 * when they work on Lebre (`isProfessional`), otherwise the client profile (`GET /users/:id/profile`).
 */
export const reviewAuthorSelect = {
  id: true,
  name: true,
  photoPath: true,
  deletedAt: true,
  professional: { select: { status: true } },
} as const;

export function reviewAuthor(
  storage: SupabaseStorageService,
  author: { id: string; name: string | null; photoPath: string | null; deletedAt: Date | null; professional: { status: string } | null },
) {
  return {
    id: author.id,
    name: author.name,
    photoUrl: author.photoPath ? storage.publicUrl(author.photoPath) : null,
    isProfessional: isActiveProfessional(author.professional),
    /** The author deleted the account: the review stays, shown as "Conta excluída", and opens no profile. */
    deletedAt: author.deletedAt,
  };
}

/** Has a professional profile that was not suspended (a deleted account suspends it). */
export const isActiveProfessional = (profile: { status: string } | null) => !!profile && profile.status !== 'SUSPENDED';

/** A user's rating as a client, from the visible stars professionals gave them. */
export async function clientRatingOf(prisma: Pick<PrismaService, 'review'>, userId: string) {
  const totals = await prisma.review.aggregate({
    where: { targetId: userId, about: 'CLIENT', ...visibleReview() },
    _avg: { stars: true },
    _count: true,
  });
  return clientRating({ avg: totals._avg.stars, count: totals._count });
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
  ) {}

  /**
   * One review per side, within 7 days of the job. The client rates the professional (stars and an
   * optional comment); the professional rates the client with stars only. Reviews are blind: each
   * stays hidden until the other side also reviews or the window ends, so nobody answers a bad
   * rating with another. If the client cancelled a booked service, or reported a
   * no-show that the admin dismissed, the professional can rate them.
   */
  async create(user: AuthUser, bookingId: string, dto: CreateReviewDto) {
    return this.prisma.$transaction(async (tx) => {
      // Locked so two reviews of the same booking at the same moment both see each other.
      await RowLocks.booking(tx, bookingId);
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new NotFoundException('Booking not found');
      if (booking.clientId !== user.id && booking.professionalId !== user.id) throw new ForbiddenException('Not your booking');
      const byClient = booking.clientId === user.id;

      const clientCancelled = booking.status === 'CANCELLED' && booking.cancelledById === booking.clientId;
      const noShow = booking.status === 'NO_SHOW' ? await tx.incident.findFirst({ where: { bookingId, type: 'NO_SHOW' } }) : null;
      const againstClient = clientCancelled || noShow?.status === 'DISMISSED';
      const windowEnd = reviewWindowEnd(booking, noShow);
      if (!windowEnd || (booking.status !== 'COMPLETED' && !(againstClient && !byClient)))
        throw new BadRequestException('A avaliação abre depois que o serviço for concluído.');
      if (windowEnd <= new Date()) throw new BadRequestException('O prazo para avaliar este serviço acabou.');
      if (!byClient && dto.comment?.trim()) throw new BadRequestException('Clients are rated with stars only');
      // Nobody rates an account that was deleted: the rating would describe no one.
      const target = byClient ? booking.professionalId : booking.clientId;
      if (await tx.user.count({ where: { id: target, deletedAt: { not: null } } })) throw new ConflictException('Esta conta foi excluída.');

      const exists = await tx.review.findUnique({ where: { bookingId_authorId: { bookingId, authorId: user.id } } });
      if (exists) throw new ConflictException('Você já avaliou este serviço.');

      // The other side already reviewed: both show now. A cancelled or missed booking has no review from the client.
      const other = await tx.review.findFirst({ where: { bookingId, authorId: { not: user.id } } });
      const now = new Date();
      const revealAt = other || booking.status !== 'COMPLETED' ? now : windowEnd;
      if (other) await tx.review.update({ where: { id: other.id }, data: { revealAt: now } });

      return tx.review
        .create({
          data: {
            bookingId,
            authorId: user.id,
            targetId: target,
            about: byClient ? 'PROFESSIONAL' : 'CLIENT',
            stars: dto.stars,
            comment: byClient ? dto.comment?.trim() || null : null,
            revealAt,
          },
        })
        .catch((error: unknown) => {
          // Two taps at once both pass the check above; the unique index stops the second one.
          if (isUniqueViolation(error)) throw new ConflictException('Você já avaliou este serviço.');
          throw error;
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
