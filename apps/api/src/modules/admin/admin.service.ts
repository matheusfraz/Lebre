import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService } from '../../database/prisma.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReviewVerificationDto } from './dto/review-verification.dto';
import { UpdateQueueItemDto } from './dto/update-queue-item.dto';

const VERIFICATION_FILES_RETENTION_DAYS = 30;

const whatsappLink = (phone: string | null, text: string) =>
  phone ? `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}` : null;

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Orders without quotes that need a manual contact, with ready-made WhatsApp links. */
  async listQueue() {
    const items = await this.prisma.adminQueueItem.findMany({
      where: { status: { not: 'RESOLVED' } },
      orderBy: { createdAt: 'asc' },
      include: {
        order: {
          include: {
            category: { select: { name: true } },
            address: { select: { neighborhood: true, city: true } },
            client: { select: { name: true, phone: true } },
          },
        },
      },
    });
    const proIds = [...new Set(items.flatMap((i) => i.suggestedProIds))];
    const pros = await this.prisma.user.findMany({ where: { id: { in: proIds } }, select: { id: true, name: true, phone: true } });
    const byId = new Map(pros.map((p) => [p.id, p]));

    return items.map((item) => {
      const category = item.order.category.name.toLowerCase();
      return {
        ...item,
        clientWhatsapp: whatsappLink(item.order.client.phone, `Olá! Aqui é do Lebre, sobre o seu pedido de ${category}.`),
        suggestions: item.suggestedProIds
          .map((id) => byId.get(id))
          .filter((p) => !!p)
          .map((p) => ({
            ...p,
            whatsapp: whatsappLink(
              p.phone,
              `Olá! Aqui é do Lebre. Tem um pedido de ${category} em ${item.order.address.neighborhood} esperando orçamento.`,
            ),
          })),
      };
    });
  }

  updateQueueItem(id: string, dto: UpdateQueueItemDto) {
    return this.prisma.adminQueueItem.update({
      where: { id },
      data: { ...dto, contactedAt: dto.status === 'CONTACTED' ? new Date() : undefined },
    });
  }

  listPendingVerifications() {
    return this.prisma.verification.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      include: { professional: { select: { city: true, user: { select: { name: true, phone: true } } } } },
    });
  }

  /** Temporary links to the documents. Every access is logged (LGPD). */
  async getVerificationFiles(admin: AuthUser, id: string) {
    const v = await this.prisma.verification.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Verification not found');
    if (v.filesDeletedAt) throw new BadRequestException('Files were already deleted');
    this.logger.log(`Admin ${admin.id} opened verification files ${id}`);
    const [documentFront, documentBack, selfie] = await Promise.all(
      [v.documentFrontPath, v.documentBackPath, v.selfiePath].map((p) =>
        this.storage.createDownloadUrl(p, BusinessRules.DOCUMENT_URL_TTL_SECONDS),
      ),
    );
    return { documentFront, documentBack, selfie };
  }

  async reviewVerification(admin: AuthUser, id: string, dto: ReviewVerificationDto) {
    const v = await this.prisma.verification.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Verification not found');
    if (v.status !== 'PENDING') throw new BadRequestException('Already reviewed');

    return this.prisma.$transaction(async (tx) => {
      // Only a PENDING verification changes, so two admins reviewing at once cannot both decide.
      const claimed = await tx.verification.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: dto.decision, reason: dto.reason, reviewerId: admin.id, reviewedAt: new Date() },
      });
      if (claimed.count === 0) throw new ConflictException('Already reviewed');
      const updated = await tx.verification.findUniqueOrThrow({ where: { id } });
      if (dto.decision === 'APPROVED') {
        await tx.professionalProfile.update({ where: { userId: v.professionalId }, data: { verifiedAt: new Date() } });
        // Clients who asked to be told when a professional of this category is available in their city.
        const alerts = await tx.$queryRaw<{ id: string; client_id: string }[]>`
          SELECT da.id, da.client_id
          FROM demand_alerts da
          JOIN professional_categories pc ON pc.category_id = da.category_id AND pc.professional_id = ${v.professionalId}::uuid
          JOIN professional_profiles p ON p.user_id = pc.professional_id
          WHERE da.notified_at IS NULL AND lower(p.city) = lower(da.city)
        `;
        if (alerts.length > 0) {
          await this.notifications.enqueue(
            [...new Set(alerts.map((a) => a.client_id))],
            { type: 'demand.professional_available', title: 'Novo profissional na sua cidade', body: 'Já dá para fazer o seu pedido' },
            tx,
          );
          await tx.demandAlert.updateMany({ where: { id: { in: alerts.map((a) => a.id) } }, data: { notifiedAt: new Date() } });
        }
      }
      return updated;
    });
  }

  /** Expired orders and demand alerts by category and neighborhood, to guide recruiting. */
  demandReport() {
    return this.prisma.$queryRaw<{ category: string; neighborhood: string; expired_orders: number; alerts: number }[]>`
      SELECT c.name AS category, a.neighborhood,
             COUNT(DISTINCT o.id)::int AS expired_orders,
             (SELECT COUNT(*)::int FROM demand_alerts da WHERE da.category_id = c.id AND da.notified_at IS NULL) AS alerts
      FROM orders o
      JOIN categories c ON c.id = o.category_id
      JOIN addresses a ON a.id = o.address_id
      WHERE o.status = 'EXPIRED' AND o.created_at > now() - interval '90 days'
      GROUP BY c.id, c.name, a.neighborhood
      ORDER BY expired_orders DESC
    `;
  }

  listReports() {
    return this.prisma.report.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'asc' },
      // `reason` is a code (HARASSMENT, SCAM, FAKE_PROFILE, SPAM, OTHER) and `details` what the author wrote.
      include: { author: { select: { name: true } }, target: { select: { name: true, phone: true, deletedAt: true } } },
    });
  }

  /** Daily: delete verification documents some days after review (LGPD data minimization). */
  async purgeReviewedVerificationFiles(): Promise<number> {
    const due = await this.prisma.verification.findMany({
      where: {
        status: { not: 'PENDING' },
        filesDeletedAt: null,
        reviewedAt: { lte: new Date(Date.now() - VERIFICATION_FILES_RETENTION_DAYS * 24 * 3600_000) },
      },
      take: 100,
    });
    for (const v of due) {
      await this.storage.remove('private', [v.documentFrontPath, v.documentBackPath, v.selfiePath]);
      await this.prisma.verification.update({ where: { id: v.id }, data: { filesDeletedAt: new Date() } });
    }
    return due.length;
  }
}
