import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { isUniqueViolation } from '../../database/prisma-errors';
import { CreateReviewDto } from './dto/create-review.dto';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** After a completed booking, one review per side. If the client cancelled a booked service, the professional can review them. */
  async create(user: AuthUser, bookingId: string, dto: CreateReviewDto) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    const clientCancelled = booking.status === 'CANCELLED' && booking.cancelledById === booking.clientId && user.id === booking.professionalId;
    if (booking.status !== 'COMPLETED' && !clientCancelled) throw new BadRequestException('Reviews open after the job is completed');

    let targetId: string;
    if (booking.clientId === user.id) targetId = booking.professionalId;
    else if (booking.professionalId === user.id) targetId = booking.clientId;
    else throw new ForbiddenException('Not your booking');

    const exists = await this.prisma.review.findUnique({ where: { bookingId_authorId: { bookingId, authorId: user.id } } });
    if (exists) throw new ConflictException('You already reviewed this job');

    // Two taps at once both pass the check above; the unique index stops the second one.
    return this.prisma.review.create({ data: { ...dto, bookingId, authorId: user.id, targetId } }).catch((error: unknown) => {
      if (isUniqueViolation(error)) {
        throw new ConflictException('You already reviewed this job');
      }
      throw error;
    });
  }

  listForUser(targetId: string, query: PaginationQueryDto) {
    return this.prisma.review.findMany({
      where: { targetId },
      orderBy: { createdAt: 'desc' },
      skip: query.skip,
      take: query.pageSize,
      select: { id: true, stars: true, comment: true, createdAt: true, author: { select: { name: true } } },
    });
  }
}
