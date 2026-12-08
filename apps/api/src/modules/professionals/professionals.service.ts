import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { assertInServiceArea, isInServiceArea } from '../../common/geo/service-area';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { EncryptionService } from '../../integrations/crypto/encryption.service';
import { StoragePaths, VERIFICATION_FILES, isVerificationSet } from '../../integrations/supabase/storage-paths';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { isUniqueViolation } from '../../database/prisma-errors';
import { RowLocks } from '../../database/row-locks';
import { CPF_HASH_PURPOSE, cpfContext, isValidCpf } from './cpf';
import { eligibleProfessional, point, score, withinRadius } from '../ranking/ranking.sql';
import { CreateProfessionalDto } from './dto/create-professional.dto';
import { SearchProfessionalsDto } from './dto/search-professionals.dto';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { UpdateProfessionalDto } from './dto/update-professional.dto';

interface SearchRow {
  professional_id: string;
  name: string | null;
  photo_path: string | null;
  description: string | null;
  distance_km: number;
  adjusted_rating: number | null;
  rating_count: number | null;
  score: number;
}

@Injectable()
export class ProfessionalsService {
  private readonly trialMonths: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly encryption: EncryptionService,
    config: ConfigService,
  ) {
    this.trialMonths = Number(config.get('FREE_TRIAL_MONTHS', 4));
  }

  /** Same account becomes a professional: profile, metrics and a free-trial subscription. */
  async create(userId: string, { categoryIds: picked, ...data }: CreateProfessionalDto) {
    assertInServiceArea(data.baseLatitude, data.baseLongitude);
    const categoryIds = await this.activeCategoryIds(picked);
    const existing = await this.prisma.professionalProfile.findUnique({ where: { userId } });
    if (existing) throw new ConflictException('You already have a professional profile');

    const trialEndsAt = new Date();
    trialEndsAt.setMonth(trialEndsAt.getMonth() + this.trialMonths);

    return this.prisma.professionalProfile.create({
      data: {
        ...data,
        userId,
        categories: { create: categoryIds.map((categoryId) => ({ categoryId })) },
        metrics: { create: {} },
        subscription: { create: { trialEndsAt } },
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
    return { ...profile, completedBookings };
  }

  async updateMine(userId: string, dto: UpdateProfessionalDto) {
    if (dto.baseLatitude !== undefined || dto.baseLongitude !== undefined) {
      const current = await this.prisma.professionalProfile.findUniqueOrThrow({ where: { userId } });
      assertInServiceArea(dto.baseLatitude ?? current.baseLatitude, dto.baseLongitude ?? current.baseLongitude);
    }
    return this.prisma.professionalProfile.update({ where: { userId }, data: dto });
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

  /** Client showcase: eligible professionals of a category whose radius covers the client, best score first. */
  async search(query: SearchProfessionalsDto) {
    // Outside the cities Lebre serves there is nobody to show (the app shows "em breve").
    if (!isInServiceArea(query.latitude, query.longitude)) return [];
    const target = point(query.latitude, query.longitude);
    const rows = await this.prisma.$queryRaw<SearchRow[]>`
      SELECT p.user_id AS professional_id, u.name, u.photo_path, p.description,
             round((ST_Distance(p.base_location, ${target}) / 1000.0)::numeric, 1)::float AS distance_km,
             m.adjusted_rating, m.rating_count,
             ${score(target)} AS score
      FROM professional_profiles p
      JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
      JOIN professional_categories pc ON pc.professional_id = p.user_id AND pc.category_id = ${query.categoryId}::uuid
      JOIN subscriptions s ON s.professional_id = p.user_id
      LEFT JOIN professional_metrics m ON m.professional_id = p.user_id
      WHERE ${eligibleProfessional} AND ${withinRadius(target)}
      ORDER BY score DESC
      LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}
    `;
    // Distance is rounded and the address is never exposed.
    return rows.map((r) => ({
      id: r.professional_id,
      name: r.name,
      photoUrl: r.photo_path ? this.storage.publicUrl(r.photo_path) : null,
      description: r.description,
      distanceKm: Math.max(1, Math.round(r.distance_km)),
      rating: r.adjusted_rating,
      ratingCount: r.rating_count ?? 0,
    }));
  }

  /** Professionals the client saved with the heart, newest first. */
  async listFavorites(clientId: string) {
    const favorites = await this.prisma.favoriteProfessional.findMany({
      where: { clientId, professional: { user: { deletedAt: null } } },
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
      rating: p.metrics?.adjustedRating ?? null,
      ratingCount: p.metrics?.ratingCount ?? 0,
    }));
  }

  async addFavorite(clientId: string, professionalId: string) {
    if (clientId === professionalId) throw new BadRequestException('You cannot favorite yourself');
    const exists = await this.prisma.professionalProfile.count({ where: { userId: professionalId } });
    if (!exists) throw new NotFoundException('Professional not found');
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

  /** Public profile shown to clients. */
  async getPublic(id: string) {
    const profile = await this.prisma.professionalProfile.findUnique({
      where: { userId: id },
      select: {
        userId: true,
        description: true,
        city: true,
        status: true,
        verifiedAt: true,
        createdAt: true,
        user: { select: { name: true, photoPath: true, reviewsReceived: { where: { about: 'PROFESSIONAL', revealAt: { lte: new Date() } }, orderBy: { createdAt: 'desc' }, take: 10, select: { stars: true, comment: true, createdAt: true, author: { select: { name: true } } } } } },
        categories: { select: { category: { select: { id: true, name: true, slug: true } } } },
        metrics: { select: { adjustedRating: true, ratingCount: true } },
        _count: { select: { bookings: { where: { status: 'COMPLETED' } } } },
      },
    });
    if (!profile) throw new NotFoundException('Professional not found');
    const { user, _count, ...rest } = profile;
    return {
      ...rest,
      name: user.name,
      photoUrl: user.photoPath ? this.storage.publicUrl(user.photoPath) : null,
      reviews: user.reviewsReceived,
      completedBookings: _count.bookings,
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
    if (!isValidCpf(cpf)) throw new BadRequestException('Invalid CPF');
    const cpfHash = this.encryption.lookupHash(cpf, CPF_HASH_PURPOSE);

    // The client calls this number after a booking, so it must really be theirs.
    const { phoneVerifiedAt } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phoneVerifiedAt: true } });
    if (!phoneVerifiedAt) throw new ConflictException('Confirm your phone by SMS first');

    return this.prisma.$transaction(async (tx) => {
      // Row lock on the profile: two submissions at once cannot both pass the "already under review" check.
      await RowLocks.professional(tx, userId);
      const pending = await tx.verification.findFirst({ where: { professionalId: userId, status: 'PENDING' } });
      if (pending) throw new ConflictException('A verification is already under review');

      const otherAccount = await tx.professionalProfile.count({ where: { cpfHash, userId: { not: userId } } });
      if (otherAccount) throw new ConflictException('This CPF is already linked to another account');

      await tx.professionalProfile
        .update({ where: { userId }, data: { cpfEncrypted: this.encryption.encrypt(cpf, cpfContext(userId)), cpfHash } })
        .catch((error: unknown) => {
          if (isUniqueViolation(error)) {
            throw new ConflictException('This CPF is already linked to another account');
          }
          throw error;
        });
      return tx.verification.create({
        data: {
          professionalId: userId,
          documentFrontPath: dto.documentFrontPath,
          documentBackPath: dto.documentBackPath,
          selfiePath: dto.selfiePath,
        },
        select: { id: true, status: true, createdAt: true },
      });
    });
  }
}
