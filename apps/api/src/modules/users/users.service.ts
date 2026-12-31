import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../database/prisma.service';
import { isUniqueViolation } from '../../database/prisma-errors';
import { RowLocks } from '../../database/row-locks';
import { CitiesService } from '../cities/cities.service';
import { keptPercentOf } from '../bookings/kept-services';
import { clientRatingOf, isActiveProfessional, ratingOf } from '../reviews/ratings';
import { visibleReview } from '../reviews/review-window';
import { latestReviews } from '../reviews/latest-reviews';
import { CepService } from '../../integrations/cep/cep.service';
import { StoragePaths, isProfilePhotoPath } from '../../integrations/supabase/storage-paths';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { AccountDeletionService } from './account-deletion.service';
import { TAKES_SLOT } from '../professionals/capacity.service';
import { hasBlocked } from '../safety/blocks';
import { CreateAddressDto } from './dto/create-address.dto';
import type { FindCepDto } from './dto/find-cep.dto';
import { accountNotices, closeNotice } from '../sanctions/account-notices';
import { CURRENT_LEGAL, isLegalDocument, LEGAL_DOCUMENTS, SUPPORT_EMAIL } from '../legal/legal-documents';
import { CreateConsentDto } from './dto/create-consent.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { pixDueOf } from '../subscriptions/pix-window';
import { standingSelect, subscriptionInGoodStanding, type SubscriptionStanding } from '../subscriptions/standing';
import type { Plan, ProfessionalStatus } from '../../generated/prisma/enums.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly cep: CepService,
    private readonly accountDeletion: AccountDeletionService,
    private readonly cities: CitiesService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        professional: {
          select: {
            status: true,
            plan: true,
            verifiedAt: true,
            subscription: { select: { ...standingSelect, billingMethod: true, nextChargeAt: true } },
            verifications: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, reason: true, createdAt: true } },
            _count: { select: { bookings: { where: TAKES_SLOT } } },
          },
        },
        _count: { select: { addresses: true } },
        consents: {
          where: { OR: LEGAL_DOCUMENTS.map((document) => ({ document, version: CURRENT_LEGAL[document].version })) },
          select: { document: true },
        },
      },
    });
    const { professional, _count, consents, suspendedUntil: _until, bannedAt: _banned, ...rest } = user;
    const accepted = new Set(consents.map((c) => c.document));
    return {
      ...rest,
      // Sign-in is an e-mail code; the sign-up steps then ask for name, phone and a first address.
      onboarded: !!user.name && !!user.phone && _count.addresses > 0,
      // Terms and privacy policy whose current version was not accepted yet: the app asks before going on.
      pendingConsents: LEGAL_DOCUMENTS.filter((d) => !accepted.has(d)),
      photoUrl: user.photoPath ? this.storage.publicUrl(user.photoPath) : null,
      professional: professional && this.professionalState(professional),
      // Suspended now (why and until when), and the warnings the app still has to show.
      ...(await accountNotices(this.prisma, userId)),
    };
  }

  /**
   * Where a professional stands: verification (documents sent, approved or refused with a reason), subscription,
   * and from these whether they take new work. The app builds the "Trabalho" tab and the profile notices from it.
   */
  private professionalState(professional: {
    status: ProfessionalStatus;
    plan: Plan;
    verifiedAt: Date | null;
    subscription: (SubscriptionStanding & Parameters<typeof pixDueOf>[0]) | null;
    verifications: { status: string; reason: string | null; createdAt: Date }[];
    _count: { bookings: number };
  }) {
    const { subscription: s } = professional;
    const subscriptionActive = subscriptionInGoodStanding(s);
    const pix = pixDueOf(s);
    return {
      status: professional.status,
      plan: professional.plan,
      verifiedAt: professional.verifiedAt,
      // The latest documents sent: PENDING (em análise), APPROVED, or REJECTED with the reason (send again).
      verification: professional.verifications[0] ?? null,
      subscriptionActive,
      subscriptionStatus: s?.status ?? null,
      // Cancelled with paid days left, or 30 days bought: working until then, unless they subscribe again.
      accessUntil: (s?.status === 'CANCELLED' || (s?.status === 'PREPAID' && !s.nextChargeAt)) && subscriptionActive ? s.accessUntil : null,
      // Verified and subscription in good standing: shows to clients, gets orders, sends quotes.
      working: !!professional.verifiedAt && subscriptionActive,
      // Services booked and not finished yet: they go on even while the professional is paused.
      activeJobs: professional._count.bookings,
      // Free period with no way to pay chosen: the day it ends, when the professional is paused unless they choose one.
      cardRequiredBy: s?.status === 'TRIAL' && !s.asaasSubscriptionId ? s.trialEndsAt : null,
      // The month's Pix, once its code is out: what the app reminds them to pay.
      pixDue: pix?.open ? { dueDate: pix.dueDate, overdue: pix.overdue } : null,
    };
  }

  async updateMe(userId: string, dto: UpdateUserDto) {
    // Only a photo uploaded through this user's own upload link.
    if (dto.photoPath && !isProfilePhotoPath(dto.photoPath, userId)) throw new BadRequestException('Invalid photo path');
    const before = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, photoPath: true, phone: true, professional: { select: { verifiedAt: true } } },
    });
    // The clients trust the badge because someone compared this name with the document.
    if (dto.name !== undefined && dto.name !== before.name && before.professional?.verifiedAt) {
      throw new ConflictException({
        message: `Seu nome foi conferido com o documento e não pode mais ser trocado. Se precisar, escreva para ${SUPPORT_EMAIL}.`,
        code: 'name_locked',
      });
    }
    // Another number is no longer the one confirmed by SMS.
    const phoneChanged = dto.phone !== undefined && dto.phone !== before.phone;
    const user = await this.prisma.user
      .update({ where: { id: userId }, data: { ...dto, ...(phoneChanged ? { phoneVerifiedAt: null } : {}) } })
      .catch(refusePhoneInUse);
    // The replaced photo is no longer shown anywhere. Best effort: a failure only leaves an orphan file.
    if (dto.photoPath && before.photoPath && before.photoPath !== user.photoPath)
      await this.storage.remove('public', [before.photoPath]).catch(() => undefined);
    return user;
  }

  /**
   * A professional confirms their phone with an SMS code through Supabase Auth (a phone change on the
   * e-mail account). Once confirmed, the number is in the token: it becomes the account's phone, unless
   * another account already uses it: who had it first keeps it.
   */
  async confirmPhone(user: AuthUser) {
    if (!user.confirmedPhone) throw new BadRequestException('Confirm the SMS code first');
    await this.prisma.user
      .update({ where: { id: user.id }, data: { phone: user.confirmedPhone, phoneVerifiedAt: new Date() } })
      .catch(refusePhoneInUse);
    return this.getMe(user.id);
  }

  createPhotoUploadUrl(userId: string) {
    return this.storage.createUploadUrl('public', StoragePaths.profilePhoto(userId));
  }

  closeNotice(userId: string, id: string): Promise<void> {
    return closeNotice(this.prisma, userId, id);
  }

  /** Account deletion: see AccountDeletionService for what is erased and what is kept anonymized. */
  deleteMe(userId: string): Promise<void> {
    return this.accountDeletion.deleteAccount(userId);
  }

  /**
   * Reviews other people left about me (as a client or as a professional), newest first, each person once with their latest.
   * The ones professionals left while they wait for me only count in `waiting`. `asClient` is my rating as a client and
   * `clientKeptPercent` my services kept, as professionals see them.
   */
  async myReviews(userId: string) {
    const [reviews, work, asClient, waiting, clientKeptPercent] = await Promise.all([
      latestReviews(this.prisma, this.storage, { targetId: userId, take: 20 }),
      // The work rating counts only reviews about my work; my rating as a client is apart (stars only).
      ratingOf(this.prisma, 'PROFESSIONAL', userId),
      clientRatingOf(this.prisma, userId),
      this.prisma.review.count({ where: { targetId: userId, revealAt: null } }),
      keptPercentOf(this.prisma, 'client', userId),
    ]);
    return {
      average: work.avg,
      count: work.count,
      reviews,
      asClient,
      clientKeptPercent,
      waiting,
    };
  }

  /**
   * Anyone's public profile, opened by tapping the author of a review: name, photo, the city of the
   * main address (never the street), the rating as a client (shown from 3 people, like on orders),
   * services hired, and whether they also work on Lebre. Deleted and banned accounts are not found.
   */
  /** Not found for a deleted or banned account or for someone who blocked the viewer; `blockedByMe` when the viewer blocked them. */
  async publicProfile(viewerId: string, id: string) {
    if (await hasBlocked(this.prisma, id, viewerId)) throw new NotFoundException('User not found');
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null, bannedAt: null },
      select: {
        id: true,
        name: true,
        photoPath: true,
        createdAt: true,
        // The default address, as the profile tab shows it (the oldest one if none is marked).
        addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }], take: 1, select: { city: true, state: true } },
        professional: { select: { status: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    const [asClient, clientKeptPercent, completedAsClient] = await Promise.all([
      clientRatingOf(this.prisma, id),
      keptPercentOf(this.prisma, 'client', id),
      this.prisma.booking.count({ where: { clientId: id, status: 'COMPLETED' } }),
    ]);
    const home = user.addresses[0];
    return {
      id: user.id,
      name: user.name,
      photoUrl: user.photoPath ? this.storage.publicUrl(user.photoPath) : null,
      city: home?.city ?? null,
      state: home?.state ?? null,
      createdAt: user.createdAt,
      asClient,
      clientKeptPercent,
      completedAsClient,
      // The app shows the professional profile instead (GET /professionals/:id), which has both ratings.
      isProfessional: isActiveProfessional(user.professional),
      blockedByMe: await hasBlocked(this.prisma, viewerId, id),
    };
  }

  /** LGPD data export: everything Lebre stores about the user. */
  exportMe(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        addresses: true,
        consents: true,
        professional: {
          include: {
            categories: true,
            verifications: { select: { status: true, createdAt: true } },
            workPhotos: { select: { caption: true, createdAt: true } },
          },
        },
        ordersAsClient: { include: { quotes: { include: { starts: true } } } },
        bookingsAsClient: true,
        reviewsWritten: true,
        // Not the ones still hidden from everyone while the client has not answered that the service is finished.
        reviewsReceived: { where: visibleReview() },
        messages: { select: { text: true, createdAt: true } },
        sanctions: { select: { kind: true, reason: true, endsAt: true, liftedAt: true, createdAt: true } },
      },
    });
  }

  /** The default address first, then the others in the order they were saved. */
  listAddresses(userId: string) {
    return this.prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
  }

  async findCep(dto: FindCepDto) {
    const found = await this.cep.findByStreet(dto.state.toUpperCase(), dto.city.trim(), dto.street.trim(), dto.number);
    if (!found) throw new NotFoundException('CEP not found');
    return found;
  }

  async lookupCep(cep: string) {
    const found = await this.cep.lookup(cep);
    if (!found) throw new NotFoundException('CEP not found');
    return found;
  }

  /** Street, neighborhood, city and state come from the CEP; the user only adds the number and the complement. */
  async createAddress(userId: string, dto: CreateAddressDto) {
    const found = await this.cep.lookup(dto.zipCode);
    if (!found) throw new BadRequestException('CEP not found');
    // A CEP that covers a whole city has no street or neighborhood: those are the only ones typed.
    const street = found.street ?? dto.street?.trim();
    const neighborhood = found.neighborhood ?? dto.neighborhood?.trim();
    if (!street || !neighborhood) throw new BadRequestException('This CEP covers the whole city: send the street and the neighborhood');
    const city = await this.cities.resolve(found);
    if (!city) throw new BadRequestException('Unknown city for this CEP');
    const point = this.cities.addressPoint(city, dto);
    return this.prisma.$transaction(async (tx) => {
      await RowLocks.userAddresses(tx, userId);
      // The first address is the default one (the city on the profile) until the user picks another.
      const isDefault = (await tx.address.count({ where: { userId, isDefault: true } })) === 0;
      return tx.address.create({
        data: {
          userId,
          isDefault,
          label: dto.label ?? null,
          text: `${street}, ${dto.number.trim()}`,
          complement: dto.complement?.trim() || null,
          neighborhood,
          // Spelled as in the list of cities, which the professionals pick from.
          city: city.name,
          state: city.state,
          cityId: city.id,
          zipCode: found.zipCode,
          latitude: point.latitude,
          longitude: point.longitude,
        },
      });
    });
  }

  /** Makes this the default address (Perfil > Endereços): the profile shows its city. The home screen pick never changes it. */
  async setDefaultAddress(userId: string, id: string) {
    await this.findOwnAddress(userId, id);
    return this.prisma.$transaction(async (tx) => {
      await RowLocks.userAddresses(tx, userId);
      await tx.address.updateMany({ where: { userId, isDefault: true, id: { not: id } }, data: { isDefault: false } });
      return tx.address.update({ where: { id }, data: { isDefault: true } });
    });
  }

  async updateAddress(userId: string, id: string, dto: UpdateAddressDto) {
    await this.findOwnAddress(userId, id);
    return this.prisma.address.update({ where: { id }, data: dto });
  }

  async deleteAddress(userId: string, id: string): Promise<void> {
    await this.findOwnAddress(userId, id);
    // Orders keep pointing at their address (the professional goes there), so it stays.
    if (await this.prisma.order.count({ where: { addressId: id } })) throw new ConflictException('This address is used by an order');
    await this.prisma.$transaction(async (tx) => {
      await RowLocks.userAddresses(tx, userId);
      // The first address is part of the sign-up (`onboarded`): an account always keeps one. Counted with the lock, so two
      // deletions at once cannot leave it with none.
      if ((await tx.address.count({ where: { userId } })) <= 1) throw new ConflictException('Keep at least one address');
      const removed = await tx.address.delete({ where: { id } });
      if (!removed.isDefault) return;
      // Without its default the account would have no city on the profile: the oldest remaining address takes over.
      const next = await tx.address.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    });
  }

  registerDevice(userId: string, dto: RegisterDeviceDto) {
    return this.prisma.device.upsert({
      where: { pushToken: dto.pushToken },
      create: { ...dto, userId },
      update: { userId, platform: dto.platform },
    });
  }

  async removeDevice(userId: string, pushToken: string): Promise<void> {
    await this.prisma.device.deleteMany({ where: { userId, pushToken } });
  }

  /** Terms and privacy policy: only their current version (an app showing an older text accepts it again). */
  createConsent(userId: string, dto: CreateConsentDto, ip: string | undefined) {
    if (isLegalDocument(dto.document) && dto.version !== CURRENT_LEGAL[dto.document].version) {
      throw new ConflictException('This is not the current version of the document');
    }
    return this.prisma.consent.create({ data: { ...dto, userId, ip } });
  }

  private async findOwnAddress(userId: string, id: string) {
    const address = await this.prisma.address.findFirst({ where: { id, userId } });
    if (!address) throw new NotFoundException('Address not found');
    return address;
  }
}

/** The phone is the only unique field those updates write. The database decides, so two accounts saving it at once cannot both pass. */
function refusePhoneInUse(error: unknown): never {
  if (!isUniqueViolation(error)) throw error;
  throw new ConflictException({
    message: `Este celular já está em outra conta do Lebre. Confira o número. Se ele é seu, escreva para ${SUPPORT_EMAIL}.`,
    code: 'phone_in_use',
  });
}
