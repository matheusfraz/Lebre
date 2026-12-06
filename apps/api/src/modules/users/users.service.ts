import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService } from '../../database/prisma.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { CreateConsentDto } from './dto/create-consent.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        professional: {
          select: { status: true, plan: true, verifiedAt: true, subscription: { select: { status: true, trialEndsAt: true, overdueSince: true } } },
        },
      },
    });
    const { professional, ...rest } = user;
    return {
      ...rest,
      photoUrl: user.photoPath ? this.storage.publicUrl(user.photoPath) : null,
      professional: professional && {
        status: professional.status,
        plan: professional.plan,
        verifiedAt: professional.verifiedAt,
        // The app shows the "Trabalho" tab only while this is true.
        subscriptionActive: subscriptionInGoodStanding(professional.subscription),
      },
    };
  }

  updateMe(userId: string, dto: UpdateUserDto) {
    return this.prisma.user.update({ where: { id: userId }, data: dto });
  }

  createPhotoUploadUrl(userId: string) {
    return this.storage.createUploadUrl('public', `profiles/${userId}/${randomUUID()}.jpg`);
  }

  /**
   * Account deletion (App Store and Google Play requirement): personal data is anonymized;
   * records the law requires (billing, access logs) are kept.
   */
  async deleteMe(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.address.deleteMany({ where: { userId } });
      await tx.device.deleteMany({ where: { userId } });
      await tx.demandAlert.deleteMany({ where: { clientId: userId } });
      await tx.professionalProfile.updateMany({
        where: { userId },
        data: { status: 'SUSPENDED', description: null, cpfEncrypted: null },
      });
      await tx.user.update({
        where: { id: userId },
        data: { name: null, phone: null, email: null, photoPath: null, deletedAt: new Date() },
      });
    });
  }

  /** LGPD data export: everything Lebre stores about the user. */
  exportMe(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        addresses: true,
        consents: true,
        professional: { include: { categories: true, verifications: { select: { status: true, createdAt: true } } } },
        ordersAsClient: { include: { quotes: true } },
        bookingsAsClient: true,
        reviewsWritten: true,
        reviewsReceived: true,
        messages: { select: { text: true, createdAt: true } },
      },
    });
  }

  listAddresses(userId: string) {
    return this.prisma.address.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
  }

  createAddress(userId: string, dto: CreateAddressDto) {
    return this.prisma.address.create({ data: { ...dto, userId } });
  }

  async updateAddress(userId: string, id: string, dto: UpdateAddressDto) {
    await this.findOwnAddress(userId, id);
    return this.prisma.address.update({ where: { id }, data: dto });
  }

  async deleteAddress(userId: string, id: string): Promise<void> {
    await this.findOwnAddress(userId, id);
    await this.prisma.address.delete({ where: { id } });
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

  createConsent(userId: string, dto: CreateConsentDto, ip: string | undefined) {
    return this.prisma.consent.create({ data: { ...dto, userId, ip } });
  }

  private async findOwnAddress(userId: string, id: string) {
    const address = await this.prisma.address.findFirst({ where: { id, userId } });
    if (!address) throw new NotFoundException('Address not found');
    return address;
  }
}

/**
 * Same rule as `eligibleProfessional` in ranking.sql.ts: free trial still running, paid, or payment late
 * for less than the grace period. Outside it the professional stops getting orders and keeps using the app as a client.
 */
function subscriptionInGoodStanding(s: { status: string; trialEndsAt: Date; overdueSince: Date | null } | null): boolean {
  if (!s) return false;
  const now = Date.now();
  if (s.status === 'TRIAL') return s.trialEndsAt.getTime() > now;
  if (s.status === 'ACTIVE') return true;
  if (s.status === 'OVERDUE') return !!s.overdueSince && s.overdueSince.getTime() > now - BusinessRules.OVERDUE_GRACE_DAYS * 86_400_000;
  return false;
}
