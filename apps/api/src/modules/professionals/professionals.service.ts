import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { EncryptionService } from '../../integrations/crypto/encryption.service';
import { StoragePaths, VERIFICATION_FILES, isVerificationSet } from '../../integrations/supabase/storage-paths';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { isUniqueViolation } from '../../database/prisma-errors';
import { RowLocks } from '../../database/row-locks';
import { CitiesService } from '../cities/cities.service';
import { keptPercentOf } from '../bookings/kept-services';
import { latestReviews } from '../reviews/latest-reviews';
import { clientRatingOf } from '../reviews/ratings';
import { ageOn, parseBirthDate } from './birth-date';
import { CPF_HASH_PURPOSE, cpfContext, isValidCpf } from './cpf';
import { shownMetrics, shownRating } from '../ranking/shown-rating';
import { eligibleProfessional, inCity, listedProfessional, score } from '../ranking/ranking.sql';
import { hasBlocked, isBlockedBetween, notBlockedSql, notBlockedWith } from '../safety/blocks';
import { goodStanding, isSuspended } from '../sanctions/account-standing';
import { trialEndFor } from '../subscriptions/free-trial';
import { CreateProfessionalDto } from './dto/create-professional.dto';
import { SearchByNameDto } from './dto/search-by-name.dto';
import { SearchProfessionalsDto } from './dto/search-professionals.dto';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { UpdateProfessionalDto } from './dto/update-professional.dto';
import { WorkPhotosService } from './work-photos.service';
import { fold, foldSql, likeLiteral } from '../../common/text/search';

interface SearchRow {
  professional_id: string;
  name: string | null;
  photo_path: string | null;
  description: string | null;
  adjusted_rating: number | null;
  rating_count: number | null;
  score: number;
}

interface NameSearchRow {
  professional_id: string;
  name: string | null;
  photo_path: string | null;
  description: string | null;
  city: string;
  state: string;
  adjusted_rating: number | null;
  rating_count: number | null;
  categories: { id: string; name: string; slug: string }[] | null;
}

@Injectable()
export class ProfessionalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly encryption: EncryptionService,
    private readonly cities: CitiesService,
    private readonly workPhotos: WorkPhotosService,
  ) {}

  /** Same account becomes a professional: profile, metrics and a free-trial subscription. */
  async create(userId: string, { categoryIds: picked, cityId, ...data }: CreateProfessionalDto) {
    const city = await this.servedCity(cityId);
    const categoryIds = await this.activeCategoryIds(picked);
    const existing = await this.prisma.professionalProfile.findUnique({ where: { userId } });
    if (existing) throw new ConflictException('You already have a professional profile');

    return this.prisma.professionalProfile.create({
      data: {
        ...data,
        ...city,
        userId,
        categories: { create: categoryIds.map((categoryId) => ({ categoryId })) },
        metrics: { create: {} },
        subscription: { create: { trialEndsAt: trialEndFor() } },
      },
      include: { categories: { include: { category: true } }, subscription: true },
    });
  }

  /** My own profile, for the Perfil tab and its edit screen. */
  async getMine(userId: string) {
    const [profile, completedBookings] = await Promise.all([
      this.prisma.professionalProfile.findUniqueOrThrow({
        where: { userId },
        include: {
          categories: { include: { category: true } },
          metrics: true,
          subscription: true,
          verifications: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, reason: true, createdAt: true } },
        },
      }),
      this.prisma.booking.count({ where: { professionalId: userId, status: 'COMPLETED' } }),
    ]);
    const keptPercent = await keptPercentOf(this.prisma, 'professional', userId);
    return {
      ...profile,
      metrics: shownMetrics(profile.metrics),
      workPhotos: await this.workPhotos.list(userId),
      completedBookings,
      keptPercent,
    };
  }

  async updateMine(userId: string, { cityId, ...dto }: UpdateProfessionalDto) {
    const city = cityId !== undefined ? await this.servedCity(cityId) : {};
    return this.prisma.professionalProfile.update({ where: { userId }, data: { ...dto, ...city } });
  }

  /** The city a professional serves, any city in Brazil, with its name and state kept for display. */
  private async servedCity(cityId: number) {
    const city = await this.cities.get(cityId);
    return { cityId: city.id, city: city.name, state: city.state };
  }

  /** Replaces the categories the professional serves: the orders they see and the icons on their profile follow them. */
  async setCategories(userId: string, picked: string[]) {
    const categoryIds = await this.activeCategoryIds(picked);
    await this.prisma.$transaction([
      this.prisma.professionalCategory.deleteMany({ where: { professionalId: userId } }),
      this.prisma.professionalCategory.createMany({
        data: categoryIds.map((categoryId) => ({ professionalId: userId, categoryId })),
      }),
    ]);
    return this.getMine(userId);
  }

  /** The picked ids without repeats, refusing any that is not an active category (instead of a foreign key error). */
  private async activeCategoryIds(picked: string[]): Promise<string[]> {
    const ids = [...new Set(picked)];
    const found = await this.prisma.category.count({ where: { id: { in: ids }, active: true } });
    if (found !== ids.length) throw new BadRequestException('Unknown or inactive category');
    return ids;
  }

  /**
   * Client showcase: eligible professionals of a category in the city the client is looking at, best score
   * first. Nobody the client blocked, or who blocked them, shows up.
   */
  async search(viewerId: string, query: SearchProfessionalsDto) {
    const rows = await this.prisma.$queryRaw<SearchRow[]>`
      SELECT p.user_id AS professional_id, u.name, u.photo_path, p.description,
             m.adjusted_rating, m.rating_count,
             ${score} AS score
      FROM professional_profiles p
      JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
      JOIN professional_categories pc ON pc.professional_id = p.user_id AND pc.category_id = ${query.categoryId}::uuid
      JOIN subscriptions s ON s.professional_id = p.user_id
      LEFT JOIN professional_metrics m ON m.professional_id = p.user_id
      WHERE ${eligibleProfessional} AND ${inCity(Prisma.sql`${query.cityId}::int`)}
        AND ${notBlockedSql(Prisma.sql`p.user_id`, Prisma.sql`${viewerId}::uuid`)}
      ORDER BY score DESC
      LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}
    `;
    // The professional's address is never exposed.
    return rows.map((r) => ({
      id: r.professional_id,
      name: r.name,
      photoUrl: r.photo_path ? this.storage.publicUrl(r.photo_path) : null,
      description: r.description,
      ...shownRating({ adjustedRating: r.adjusted_rating, ratingCount: r.rating_count }),
    }));
  }

  /**
   * Search bar of the home screen: professionals whose name contains the text, accents and case aside, from
   * any city. Names that start with it come first, then the best score. Only verified professionals with the
   * subscription in good standing (as in the showcase): not one under review, refused or paused; never suspended ones,
   * nobody the viewer blocked or who blocked them, and not the viewer themselves. Only the city is shown.
   */
  async searchByName(viewerId: string, { q }: SearchByNameDto) {
    const term = likeLiteral(fold(q));
    const name = foldSql(Prisma.sql`u.name`);
    const rows = await this.prisma.$queryRaw<NameSearchRow[]>`
      SELECT p.user_id AS professional_id, u.name, u.photo_path, p.description, p.city, p.state,
             m.adjusted_rating, m.rating_count,
             (SELECT json_agg(json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) ORDER BY c.name)
                FROM professional_categories pc JOIN categories c ON c.id = pc.category_id
               WHERE pc.professional_id = p.user_id) AS categories
      FROM professional_profiles p
      JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
      LEFT JOIN subscriptions s ON s.professional_id = p.user_id
      LEFT JOIN professional_metrics m ON m.professional_id = p.user_id
      WHERE ${listedProfessional}
        AND p.user_id <> ${viewerId}::uuid
        AND ${name} LIKE ${`%${term}%`}
        AND ${notBlockedSql(Prisma.sql`p.user_id`, Prisma.sql`${viewerId}::uuid`)}
      ORDER BY (${name} LIKE ${`${term}%`}) DESC, ${score} DESC, u.name
      LIMIT ${BusinessRules.NAME_SEARCH.MAX_RESULTS}
    `;
    return rows.map((r) => ({
      id: r.professional_id,
      name: r.name,
      photoUrl: r.photo_path ? this.storage.publicUrl(r.photo_path) : null,
      description: r.description,
      ...shownRating({ adjustedRating: r.adjusted_rating, ratingCount: r.rating_count }),
      city: r.city,
      state: r.state,
      categories: r.categories ?? [],
    }));
  }

  /** Professionals the client saved with the heart, newest first. A block hides the favorite while it lasts. */
  async listFavorites(clientId: string) {
    const favorites = await this.prisma.favoriteProfessional.findMany({
      where: { clientId, professional: { user: { deletedAt: null, ...goodStanding(), ...notBlockedWith(clientId) } } },
      orderBy: { createdAt: 'desc' },
      select: {
        professional: {
          select: {
            userId: true,
            description: true,
            user: { select: { name: true, photoPath: true } },
            metrics: { select: { adjustedRating: true, ratingCount: true } },
          },
        },
      },
    });
    return favorites.map(({ professional: p }) => ({
      id: p.userId,
      name: p.user.name,
      photoUrl: p.user.photoPath ? this.storage.publicUrl(p.user.photoPath) : null,
      description: p.description,
      ...shownRating(p.metrics),
    }));
  }

  async addFavorite(clientId: string, professionalId: string) {
    if (clientId === professionalId) throw new BadRequestException('You cannot favorite yourself');
    const exists = await this.prisma.professionalProfile.count({
      where: { userId: professionalId, user: { deletedAt: null, bannedAt: null } },
    });
    if (!exists) throw new NotFoundException('Professional not found');
    if (await isBlockedBetween(this.prisma, clientId, professionalId))
      throw new ForbiddenException('You cannot favorite this professional');
    await this.prisma.favoriteProfessional.upsert({
      where: { clientId_professionalId: { clientId, professionalId } },
      create: { clientId, professionalId },
      update: {},
    });
    return { favorite: true };
  }

  async removeFavorite(clientId: string, professionalId: string) {
    await this.prisma.favoriteProfessional.deleteMany({ where: { clientId, professionalId } });
    return { favorite: false };
  }

  /**
   * Public profile shown to clients. A deleted account is not found, and neither is the profile of someone
   * who blocked the viewer. Whoever made the block still sees it, with `blockedByMe` to undo it from the menu.
   */
  async getPublic(viewerId: string, id: string) {
    if (await hasBlocked(this.prisma, id, viewerId)) throw new NotFoundException('Professional not found');
    const profile = await this.prisma.professionalProfile.findUnique({
      where: { userId: id, user: { deletedAt: null, bannedAt: null } },
      select: {
        userId: true,
        description: true,
        city: true,
        state: true,
        status: true,
        verifiedAt: true,
        createdAt: true,
        user: { select: { name: true, photoPath: true, suspendedUntil: true } },
        categories: { select: { category: { select: { id: true, name: true, slug: true } } } },
        metrics: { select: { adjustedRating: true, ratingCount: true } },
        _count: { select: { bookings: { where: { status: 'COMPLETED' } } } },
      },
    });
    if (!profile) throw new NotFoundException('Professional not found');
    const { user, _count, ...rest } = profile;
    return {
      ...rest,
      // Suspended by the admin: they take no new work for now. The app says no more than that.
      status: isSuspended(user) ? 'SUSPENDED' : rest.status,
      metrics: shownMetrics(rest.metrics),
      // A professional hires services too: their rating as a client shows next to the one for their work.
      asClient: await clientRatingOf(this.prisma, id),
      keptPercent: await keptPercentOf(this.prisma, 'professional', id),
      clientKeptPercent: await keptPercentOf(this.prisma, 'client', id),
      name: user.name,
      photoUrl: user.photoPath ? this.storage.publicUrl(user.photoPath) : null,
      reviews: await latestReviews(this.prisma, this.storage, { targetId: id, about: 'PROFESSIONAL', viewerId, take: 10 }),
      workPhotos: await this.workPhotos.list(id),
      completedBookings: _count.bookings,
      blockedByMe: await hasBlocked(this.prisma, viewerId, id),
    };
  }

  /** The professional's CPF in clear text, for the billing provider. Only this module knows how it is stored. */
  async getCpf(userId: string): Promise<string | null> {
    const profile = await this.prisma.professionalProfile.findUniqueOrThrow({
      where: { userId },
      select: { cpfEncrypted: true },
    });
    return profile.cpfEncrypted ? this.encryption.decrypt(profile.cpfEncrypted, cpfContext(userId)) : null;
  }

  /**
   * Saves the professional's CPF when it is first given on the subscription screen (billing needs it
   * before the verification). Refused if it is already linked to another account.
   */
  async saveCpf(userId: string, cpf: string): Promise<void> {
    if (!isValidCpf(cpf)) throw new BadRequestException('Invalid CPF');
    await this.prisma.$transaction(async (tx) => {
      await RowLocks.professional(tx, userId);
      await this.storeCpf(tx, userId, cpf);
    });
  }

  /**
   * One CPF per account, encrypted, with a lookup hash to find it in another account. Once the subscription
   * is registered with Asaas under a CPF, a different one is refused: billing would stay on the old one.
   */
  private async storeCpf(tx: Tx, userId: string, cpf: string): Promise<void> {
    const cpfHash = this.encryption.lookupHash(cpf, CPF_HASH_PURPOSE);
    const profile = await tx.professionalProfile.findUniqueOrThrow({
      where: { userId },
      select: { cpfHash: true, subscription: { select: { asaasCustomerId: true } } },
    });
    if (profile.cpfHash === cpfHash) return;
    if (profile.cpfHash && profile.subscription?.asaasCustomerId) {
      throw new ConflictException({ message: 'The CPF differs from the one registered for the subscription', code: 'cpf_mismatch' });
    }

    const otherAccount = await tx.professionalProfile.count({ where: { cpfHash, userId: { not: userId } } });
    if (otherAccount) throw new ConflictException({ message: 'This CPF is already linked to another account', code: 'cpf_in_use' });

    await tx.professionalProfile
      .update({ where: { userId }, data: { cpfEncrypted: this.encryption.encrypt(cpf, cpfContext(userId)), cpfHash } })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw new ConflictException({ message: 'This CPF is already linked to another account', code: 'cpf_in_use' });
        }
        throw error;
      });
  }

  /**
   * Checks a CPF typed on the verification screen before the photos are sent: the check digits (catches a
   * typo or an invented number) and whether another professional account already uses it. No free official
   * service says whether a CPF exists or whose name it is: the admin compares it with the document photo and,
   * with the birth date, on the Receita Federal site. A paid lookup (Serpro "Consulta CPF" or similar) would
   * plug in here, returning the name and birth date to compare, once the volume justifies it.
   */
  async checkCpf(userId: string, typed: string): Promise<{ valid: true }> {
    const cpf = typed.replace(/\D/g, '');
    if (!isValidCpf(cpf)) throw new BadRequestException({ message: 'Invalid CPF', code: 'invalid_cpf' });
    const cpfHash = this.encryption.lookupHash(cpf, CPF_HASH_PURPOSE);
    const otherAccount = await this.prisma.professionalProfile.count({ where: { cpfHash, userId: { not: userId } } });
    if (otherAccount) throw new ConflictException({ message: 'This CPF is already linked to another account', code: 'cpf_in_use' });
    return { valid: true };
  }

  /** Signed upload URLs for the verification files (private bucket). */
  async createVerificationUploadUrls(userId: string) {
    const folder = StoragePaths.verificationFolder(userId);
    const [documentFront, documentBack, selfie] = await Promise.all(
      VERIFICATION_FILES.map((file) => this.storage.createUploadUrl('private', StoragePaths.verificationFile(folder, file))),
    );
    return { documentFront, documentBack, selfie };
  }

  async submitVerification(userId: string, dto: SubmitVerificationDto) {
    const files = { 'document-front': dto.documentFrontPath, 'document-back': dto.documentBackPath, selfie: dto.selfiePath };
    if (!isVerificationSet(userId, files)) throw new BadRequestException('Invalid file paths');
    const cpf = dto.cpf.replace(/\D/g, '');
    if (!isValidCpf(cpf)) throw new BadRequestException({ message: 'Invalid CPF', code: 'invalid_cpf' });
    const birthDate = parseBirthDate(dto.birthDate);
    if (!birthDate) throw new BadRequestException({ message: 'Invalid birth date', code: 'invalid_birth_date' });
    const age = ageOn(birthDate);
    if (age < BusinessRules.MIN_PROFESSIONAL_AGE) throw new BadRequestException({ message: 'Must be 18 or older', code: 'underage' });
    if (age > 120) throw new BadRequestException({ message: 'Invalid birth date', code: 'invalid_birth_date' });

    // The client calls this number after a booking, so it must really be theirs (when SMS is on).
    if (BusinessRules.PHONE_SMS_VERIFICATION) {
      const { phoneVerifiedAt } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phoneVerifiedAt: true } });
      if (!phoneVerifiedAt) throw new ConflictException('Confirm your phone by SMS first');
    }

    return this.prisma.$transaction(async (tx) => {
      // Row lock on the profile: two submissions at once cannot both pass the "already under review" check.
      await RowLocks.professional(tx, userId);
      const pending = await tx.verification.findFirst({ where: { professionalId: userId, status: 'PENDING' } });
      if (pending) throw new ConflictException({ message: 'A verification is already under review', code: 'verification_pending' });
      // Approved once is for good: a paused professional comes back by registering the card, without new documents.
      const { verifiedAt } = await tx.professionalProfile.findUniqueOrThrow({ where: { userId }, select: { verifiedAt: true } });
      if (verifiedAt) throw new ConflictException({ message: 'Already verified', code: 'already_verified' });

      await this.storeCpf(tx, userId, cpf);
      return tx.verification.create({
        data: {
          professionalId: userId,
          documentFrontPath: dto.documentFrontPath,
          documentBackPath: dto.documentBackPath,
          selfiePath: dto.selfiePath,
          birthDate,
        },
        select: { id: true, status: true, reason: true, createdAt: true },
      });
    });
  }
}
