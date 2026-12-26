import { BusinessRules } from '../../config/business-rules';
import type { PrismaService } from '../../database/prisma.service';
import type { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { visibleReview } from './review-window';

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
