import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { parseAdminEmails } from '../../config/env.validation';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service';
import { fold, foldSql, likeLiteral } from '../../common/text/search';
import { toAsaasDate } from '../../integrations/asaas/asaas-dates';
import { EncryptionService } from '../../integrations/crypto/encryption.service';
import { cpfContext } from '../professionals/cpf';
import { releasedCharge } from '../subscriptions/billing-period';
import { standingSelect, subscriptionInGoodStanding } from '../subscriptions/standing';
import { SupabaseAuthAdminService } from '../../integrations/supabase/supabase-auth-admin.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { NotificationsService } from '../notifications/notifications.service';
import { listedProfessional } from '../ranking/ranking.sql';
import { inGoodStandingSql, isSuspended, standingFields, type AccountStanding } from '../sanctions/account-standing';
import { AdminActionsService } from './admin-actions.service';
import { type ListFeedbackDto } from './dto/list-feedback.dto';
import { type ListUsersDto } from './dto/list-users.dto';
import { type SignupRange, type SignupsDto } from './dto/signups.dto';
import { type ListVerificationsDto } from './dto/list-verifications.dto';
import { WorkPhotosService } from '../professionals/work-photos.service';
import { type CloseReportDto, type ListReportsDto } from './dto/report.dto';
import { ReviewVerificationDto } from './dto/review-verification.dto';
import { UpdateQueueItemDto } from './dto/update-queue-item.dto';

const VERIFICATION_FILES_RETENTION_DAYS = 30;
const REPORT_PHOTOS_RETENTION_DAYS = 30;
const UNSENT_VERIFICATION_DAYS = 2;

/**
 * "Active professional" on the dashboard: verified, subscription in good standing (free period, paid, or overdue
 * within the grace days) and not suspended or banned in any way. Expects professional_profiles as `p`, subscriptions as `s`.
 */
const activeProfessional = Prisma.sql`(${listedProfessional})`;

/**
 * The Brasília calendar day of a timestamp column. The columns hold UTC without a time zone (Prisma's TIMESTAMP(3)),
 * so they are read as UTC first; otherwise a sign-up at 22:30 in Brasília would count on the next day.
 */
const brasiliaDay = (column: Prisma.Sql) => Prisma.sql`((${column} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date`;

/** Shifts a YYYY-MM-DD day by days or months, on the calendar (no time zone involved). */
const shiftDay = (day: string, { days = 0, months = 0 }: { days?: number; months?: number }) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, d + days)).toISOString().slice(0, 10);
};

/** Size of the chart's bars and the first day they cover, all aligned on the bar size. */
function signupBuckets(range: SignupRange, today: string, first: string | null): { unit: 'day' | 'month' | 'year'; from: string } {
  if (range === '7d') return { unit: 'day', from: shiftDay(today, { days: -6 }) };
  if (range === '30d') return { unit: 'day', from: shiftDay(today, { days: -29 }) };
  const thisMonth = `${today.slice(0, 7)}-01`;
  if (range === '12m') return { unit: 'month', from: shiftDay(thisMonth, { months: -11 }) };
  const start = first ?? today;
  const months = (Number(today.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(start.slice(5, 7));
  return months > 24 ? { unit: 'year', from: `${start.slice(0, 4)}-01-01` } : { unit: 'month', from: `${start.slice(0, 7)}-01` };
}

/** Documents waiting for the admin. The ones of a banned account wait until the ban is undone. */
const pendingVerification: Prisma.VerificationWhereInput = { status: 'PENDING', professional: { user: { bannedAt: null } } };

const whatsappLink = (phone: string | null, text: string) =>
  phone ? `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}` : null;

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);
  private readonly adminEmails: string[];

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly notifications: NotificationsService,
    private readonly actions: AdminActionsService,
    private readonly authAdmin: SupabaseAuthAdminService,
    private readonly encryption: EncryptionService,
    private readonly subscriptions: SubscriptionsService,
    private readonly workPhotos: WorkPhotosService,
  ) {
    this.adminEmails = parseAdminEmails(config.get<string>('ADMIN_EMAILS'));
  }

  /**
   * First step of the admin site: the e-mail code goes out only to an existing account with is_admin and the
   * e-mail on ADMIN_EMAILS. The answer is the same for every e-mail and comes before the e-mail is sent, so
   * neither the text nor the time it takes tells who has an account or who is admin.
   */
  async requestSignInCode(rawEmail: string): Promise<{ sent: true }> {
    const email = rawEmail.trim().toLowerCase();
    if (this.adminEmails.includes(email)) {
      const user = await this.prisma.user.findUnique({ where: { email }, select: { isAdmin: true, deletedAt: true } });
      if (user?.isAdmin && !user.deletedAt) {
        void this.authAdmin.sendEmailCode(email).catch((e: unknown) => this.logger.error(`Admin sign-in code not sent: ${String(e)}`));
      }
    }
    return { sent: true };
  }

  /** Who is signed in on the admin site, and whether this session already passed the authenticator app code. */
  session(admin: AuthUser) {
    return { id: admin.id, email: admin.email, mfa: admin.mfa };
  }

  /** Numbers for the admin site's first page. Every count leaves out deleted accounts. */
  async dashboard() {
    const [accounts] = await this.prisma.$queryRaw<
      { total: number; last7: number; last30: number; clients_only: number; professionals: number }[]
    >`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE u.created_at > now() - interval '7 days')::int AS last7,
             COUNT(*) FILTER (WHERE u.created_at > now() - interval '30 days')::int AS last30,
             COUNT(*) FILTER (WHERE p.user_id IS NULL)::int AS clients_only,
             COUNT(p.user_id)::int AS professionals
      FROM users u
      LEFT JOIN professional_profiles p ON p.user_id = u.id
      WHERE u.deleted_at IS NULL
    `;
    const [pros] = await this.prisma.$queryRaw<
      { active: number; verified: number; available_now: number; suspended: number; never_verified: number }[]
    >`
      SELECT COUNT(*) FILTER (WHERE ${activeProfessional})::int AS active,
             COUNT(*) FILTER (WHERE p.verified_at IS NOT NULL)::int AS verified,
             COUNT(*) FILTER (WHERE ${activeProfessional} AND p.status = 'AVAILABLE' AND p.on_leave = false)::int AS available_now,
             COUNT(*) FILTER (WHERE p.status = 'SUSPENDED' OR NOT ${inGoodStandingSql(Prisma.sql`p.user_id`)})::int AS suspended,
             COUNT(*) FILTER (WHERE p.verified_at IS NULL)::int AS never_verified
      FROM professional_profiles p
      JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
      LEFT JOIN subscriptions s ON s.professional_id = p.user_id
    `;
    const subscriptions = await this.prisma.$queryRaw<{ status: string; count: number }[]>`
      SELECT s.status::text AS status, COUNT(*)::int AS count
      FROM subscriptions s
      JOIN users u ON u.id = s.professional_id AND u.deleted_at IS NULL
      GROUP BY s.status
    `;
    const byCity = await this.prisma.$queryRaw<{ city: string; accounts: number; professionals: number; active_professionals: number }[]>`
      WITH account_city AS (
        SELECT u.id, a.city_id
        FROM users u
        JOIN addresses a ON a.user_id = u.id AND a.is_default
        WHERE u.deleted_at IS NULL
      ),
      pro_city AS (
        SELECT p.city_id, (${activeProfessional}) AS active
        FROM professional_profiles p
        JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
        LEFT JOIN subscriptions s ON s.professional_id = p.user_id
      ),
      city_ids AS (SELECT city_id FROM account_city UNION SELECT city_id FROM pro_city)
      SELECT ci.name || ', ' || ci.state AS city,
             (SELECT COUNT(*)::int FROM account_city ac WHERE ac.city_id = c.city_id) AS accounts,
             (SELECT COUNT(*)::int FROM pro_city pc WHERE pc.city_id = c.city_id) AS professionals,
             (SELECT COUNT(*)::int FROM pro_city pc WHERE pc.city_id = c.city_id AND pc.active) AS active_professionals
      FROM city_ids c
      JOIN cities ci ON ci.id = c.city_id
      ORDER BY accounts DESC, ci.name
      LIMIT 20
    `;
    const orders = await this.prisma.$queryRaw<{ status: string; count: number }[]>`
      SELECT o.status::text AS status, COUNT(*)::int AS count
      FROM orders o
      WHERE o.created_at > now() - interval '30 days'
      GROUP BY o.status
    `;
    const [pendingVerifications, openReports] = await Promise.all([
      this.prisma.verification.count({ where: pendingVerification }),
      this.prisma.report.count({ where: { status: 'OPEN' } }),
    ]);

    return {
      accounts: {
        total: accounts.total,
        last7Days: accounts.last7,
        last30Days: accounts.last30,
        clientsOnly: accounts.clients_only,
        professionals: accounts.professionals,
      },
      professionals: {
        active: pros.active,
        availableNow: pros.available_now,
        verified: pros.verified,
        notVerified: pros.never_verified,
        suspended: pros.suspended,
      },
      subscriptions: Object.fromEntries(subscriptions.map((r) => [r.status, r.count])),
      ordersLast30Days: Object.fromEntries(orders.map((r) => [r.status, r.count])),
      byCity: byCity.map((r) => ({
        city: r.city,
        accounts: r.accounts,
        professionals: r.professionals,
        activeProfessionals: r.active_professionals,
      })),
      pending: { verifications: pendingVerifications, reports: openReports },
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Sign-up chart of the dashboard: new accounts and new professional profiles per day (7 and 30 days), per month
   * (12 months) or, for everything, per month or per year once there are more than 24 months. Counted by the
   * database on the Brasília calendar, so only the bars travel. Deleted accounts never count. `from` and `to` are
   * the days the account list uses for the same period, so its total matches the chart's.
   */
  async signups({ range = '30d' }: SignupsDto) {
    const [{ today, first }] = await this.prisma.$queryRaw<{ today: string; first: string | null }[]>`
      SELECT to_char((now() AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS today,
             to_char(MIN(${brasiliaDay(Prisma.sql`u.created_at`)}), 'YYYY-MM-DD') AS first
      FROM users u
      WHERE u.deleted_at IS NULL
    `;
    const { unit, from } = signupBuckets(range, today, first);
    const accountDay = brasiliaDay(Prisma.sql`u.created_at`);
    const proDay = brasiliaDay(Prisma.sql`p.created_at`);
    const buckets = await this.prisma.$queryRaw<{ start: string; accounts: number; professionals: number }[]>`
      WITH a AS (
        SELECT date_trunc(${unit}, ${accountDay}) AS b, COUNT(*)::int AS n
        FROM users u
        WHERE u.deleted_at IS NULL AND ${accountDay} >= ${from}::date
        GROUP BY 1
      ),
      p AS (
        SELECT date_trunc(${unit}, ${proDay}) AS b, COUNT(*)::int AS n
        FROM professional_profiles p
        JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
        WHERE ${proDay} >= ${from}::date
        GROUP BY 1
      )
      SELECT to_char(g.b, 'YYYY-MM-DD') AS start, COALESCE(a.n, 0) AS accounts, COALESCE(p.n, 0) AS professionals
      FROM generate_series(${from}::date, ${today}::date, ${`1 ${unit}`}::interval) AS g(b)
      LEFT JOIN a ON a.b = g.b
      LEFT JOIN p ON p.b = g.b
      ORDER BY g.b
    `;
    return {
      range,
      unit,
      from: range === 'all' ? null : from,
      to: today,
      buckets,
      total: {
        accounts: buckets.reduce((sum, b) => sum + b.accounts, 0),
        professionals: buckets.reduce((sum, b) => sum + b.professionals, 0),
      },
    };
  }

  /**
   * Accounts of the dashboard table, newest first: all of them, or those created on one day (Brasília time, as
   * the sign-up chart counts them), with a name or e-mail search and professional / client-only filter.
   * Deleted accounts never show, as in every dashboard number.
   */
  async listUsers({ day, from, to, q, type = 'all', standing = 'any', page, pageSize, skip }: ListUsersDto) {
    const filters: Prisma.Sql[] = [Prisma.sql`u.deleted_at IS NULL`];
    const createdOn = brasiliaDay(Prisma.sql`u.created_at`);
    if (day) filters.push(Prisma.sql`${createdOn} = ${day}::date`);
    if (from) filters.push(Prisma.sql`${createdOn} >= ${from}::date`);
    if (to) filters.push(Prisma.sql`${createdOn} <= ${to}::date`);
    const term = q?.trim();
    if (term) {
      const like = `%${likeLiteral(fold(term))}%`;
      filters.push(Prisma.sql`(${foldSql(Prisma.sql`u.name`)} LIKE ${like} OR lower(u.email) LIKE ${like})`);
    }
    if (type === 'professional') filters.push(Prisma.sql`p.user_id IS NOT NULL`);
    if (type === 'client') filters.push(Prisma.sql`p.user_id IS NULL`);
    if (standing === 'sanctioned') filters.push(Prisma.sql`NOT ${inGoodStandingSql(Prisma.sql`u.id`)}`);
    const where = Prisma.join(filters, ' AND ');

    const [{ total }] = await this.prisma.$queryRaw<{ total: number }[]>`
      SELECT COUNT(*)::int AS total
      FROM users u
      LEFT JOIN professional_profiles p ON p.user_id = u.id
      WHERE ${where}
    `;
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        name: string | null;
        email: string | null;
        phone: string | null;
        created_at: Date;
        address_city: string | null;
        pro_city: string | null;
        verified_at: Date | null;
        pro_status: string | null;
        suspended_until: Date | null;
        banned_at: Date | null;
      }[]
    >`
      SELECT u.id, u.name, u.email, u.phone, u.created_at,
             a.city || COALESCE(', ' || a.state, '') AS address_city, p.city || ', ' || p.state AS pro_city,
             p.verified_at, p.status::text AS pro_status, u.suspended_until, u.banned_at
      FROM users u
      LEFT JOIN professional_profiles p ON p.user_id = u.id
      LEFT JOIN LATERAL (SELECT city, state FROM addresses WHERE user_id = u.id AND is_default LIMIT 1) a ON true
      WHERE ${where}
      ORDER BY u.created_at DESC, u.id
      LIMIT ${pageSize} OFFSET ${skip}
    `;
    return {
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        createdAt: r.created_at,
        city: r.pro_city ?? r.address_city,
        professional: r.pro_status ? { verified: r.verified_at !== null } : null,
        suspendedUntil: isSuspended({ suspendedUntil: r.suspended_until }) ? r.suspended_until : null,
        bannedAt: r.banned_at,
      })),
      total,
      page,
      pageSize,
    };
  }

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

  /** Requests to become a verified professional: the pending ones (oldest first) or the last reviewed ones. */
  async listVerifications(query: ListVerificationsDto = {}) {
    const pending = (query.status ?? 'PENDING') === 'PENDING';
    const rows = await this.prisma.verification.findMany({
      where: pending ? pendingVerification : { status: { not: 'PENDING' } },
      orderBy: pending ? { createdAt: 'asc' } : { reviewedAt: 'desc' },
      take: pending ? 200 : 50,
      // Never the document paths: the files are only reachable through the logged, short-lived links below.
      omit: { documentFrontPath: true, documentBackPath: true, selfiePath: true },
      include: {
        professional: {
          select: {
            city: true,
            state: true,
            description: true,
            createdAt: true,
            categories: { select: { category: { select: { name: true } } } },
            user: { select: { id: true, name: true, email: true, phone: true, phoneVerifiedAt: true, createdAt: true, deletedAt: true } },
          },
        },
      },
    });
    return rows.map(({ professional: { categories, city, state, ...professional }, ...v }) => ({
      ...v,
      professional: { ...professional, city: cityLabel(city, state), categories: categories.map((c) => c.category.name) },
    }));
  }

  /**
   * Temporary links to the documents, with the CPF and birth date typed in the app, to compare with the
   * document and check the name on the Receita Federal site. Every opening is written to the admin history (LGPD).
   */
  async getVerificationFiles(admin: AuthUser, id: string) {
    const v = await this.prisma.verification.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Verification not found');
    if (v.filesDeletedAt) throw new BadRequestException('Files were already deleted');
    await this.actions.record({
      admin,
      action: 'verification.files_opened',
      targetType: 'verification',
      targetId: id,
      subjectId: v.professionalId,
    });
    const [documentFront, documentBack, selfie] = await Promise.all(
      [v.documentFrontPath, v.documentBackPath, v.selfiePath].map((p) =>
        this.storage.createDownloadUrl(p, BusinessRules.DOCUMENT_URL_TTL_SECONDS),
      ),
    );
    const { cpfEncrypted } = await this.prisma.professionalProfile.findUniqueOrThrow({
      where: { userId: v.professionalId },
      select: { cpfEncrypted: true },
    });
    const cpf = cpfEncrypted ? this.encryption.decrypt(cpfEncrypted, cpfContext(v.professionalId)) : null;
    return { documentFront, documentBack, selfie, cpf, birthDate: v.birthDate?.toISOString().slice(0, 10) ?? null };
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
      const updated = await tx.verification.findUniqueOrThrow({
        where: { id },
        omit: { documentFrontPath: true, documentBackPath: true, selfiePath: true },
      });
      await this.actions.record(
        {
          admin,
          action: dto.decision === 'APPROVED' ? 'verification.approved' : 'verification.rejected',
          targetType: 'verification',
          targetId: id,
          subjectId: v.professionalId,
          note: dto.reason,
        },
        tx,
      );
      // During the free period an approved professional starts right away; after it, once the card is registered.
      const subscription = await tx.subscription.findUnique({
        where: { professionalId: v.professionalId },
        select: { ...standingSelect, plan: true },
      });
      // A card that was waiting for this: the terms promise a word before the first charge.
      let firstCharge = '';
      if (subscription?.chargeOnHold) {
        const [, month, day] = toAsaasDate(releasedCharge(subscription.trialEndsAt)).split('-');
        firstCharge = ` A primeira cobrança de ${this.subscriptions.priceLabel(subscription.plan)} no seu cartão é em ${day}/${month}.`;
      }
      await this.notifications.enqueue(
        [v.professionalId],
        dto.decision === 'APPROVED'
          ? {
              type: 'verification.approved',
              title: 'Você foi aprovado no Lebre!',
              body: subscriptionInGoodStanding(subscription)
                ? `Seu perfil já aparece para os clientes da sua cidade e você já pode receber pedidos.${firstCharge}`
                : 'Cadastre o cartão da assinatura para aparecer para os clientes e receber pedidos.',
            }
          : {
              type: 'verification.rejected',
              title: 'Não conseguimos aprovar seus documentos',
              body: `${dto.reason ?? ''} Abra o app para enviar de novo.`.trim(),
            },
        tx,
      );
      if (dto.decision === 'REJECTED') {
        // The CPF was not confirmed as theirs, so it goes back to being free: its owner can use it, and they type it again
        // to send new documents. It stays while Asaas bills them under it.
        await tx.professionalProfile.updateMany({
          where: { userId: v.professionalId, subscription: { asaasCustomerId: null } },
          data: { cpfEncrypted: null, cpfHash: null },
        });
      }
      if (dto.decision === 'APPROVED') {
        await tx.professionalProfile.update({ where: { userId: v.professionalId }, data: { verifiedAt: new Date() } });
        // Clients who asked to be told when a professional of this category is available in their city.
        const alerts = await tx.$queryRaw<{ id: string; client_id: string }[]>`
          SELECT da.id, da.client_id
          FROM demand_alerts da
          JOIN professional_categories pc ON pc.category_id = da.category_id AND pc.professional_id = ${v.professionalId}::uuid
          JOIN professional_profiles p ON p.user_id = pc.professional_id
          WHERE da.notified_at IS NULL AND p.city_id = da.city_id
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

  /**
   * What people think of the app, newest first. The average and how many gave each star are of everyone, whatever the filter,
   * and someone who sent it more than once counts each time.
   */
  async listFeedback({ stars, page, pageSize, skip }: ListFeedbackDto) {
    const where = stars ? { stars } : {};
    const [groups, rows] = await Promise.all([
      this.prisma.feedback.groupBy({ by: ['stars'], _count: { _all: true } }),
      this.prisma.feedback.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: pageSize,
        skip,
        select: {
          id: true,
          stars: true,
          comment: true,
          createdAt: true,
          user: { select: { id: true, name: true, professional: { select: { city: true, state: true } } } },
        },
      }),
    ]);
    const byStars = [1, 2, 3, 4, 5].map((n) => ({ stars: n, count: groups.find((g) => g.stars === n)?._count._all ?? 0 }));
    const count = byStars.reduce((sum, g) => sum + g.count, 0);
    return {
      items: rows.map(({ user: { professional, ...user }, ...f }) => ({
        ...f,
        user: { ...user, professional: professional && { city: cityLabel(professional.city, professional.state) } },
      })),
      total: stars ? byStars[stars - 1].count : count,
      page,
      pageSize,
      summary: { count, average: count ? byStars.reduce((sum, g) => sum + g.stars * g.count, 0) / count : null, byStars },
    };
  }

  /**
   * Reports made from the profile menu: the open ones (oldest first) or the last closed ones. Each one says how
   * many different people reported that person (someone reporting twice counts once), so repeat cases stand out, what its
   * author added while it was open, and the punishment given from it, if any.
   */
  async listReports(query: ListReportsDto = {}) {
    const open = (query.status ?? 'OPEN') === 'OPEN';
    const person = {
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
        deletedAt: true,
        ...standingFields,
        professional: { select: { city: true, state: true } },
      },
    };
    const rows = await this.prisma.report.findMany({
      where: open ? { status: 'OPEN' } : { status: { not: 'OPEN' } },
      orderBy: open ? { createdAt: 'asc' } : { reviewedAt: 'desc' },
      take: open ? 200 : 50,
      // `reason` is a code (HARASSMENT, SCAM, FAKE_PROFILE, SPAM, WORK_PHOTO, OTHER) and `details` what the author wrote.
      include: {
        author: person,
        target: person,
        workPhoto: true,
        additions: { orderBy: { createdAt: 'asc' }, omit: { reportId: true } },
      },
    });
    const targetIds = [...new Set(rows.map((r) => r.targetId))];
    const pairs = await this.prisma.report.groupBy({ by: ['targetId', 'authorId'], where: { targetId: { in: targetIds } } });
    const peopleBy = new Map<string, number>();
    for (const { targetId } of pairs) peopleBy.set(targetId, (peopleBy.get(targetId) ?? 0) + 1);
    const given = await this.prisma.accountSanction.findMany({
      where: { reportId: { in: rows.map((r) => r.id) } },
      orderBy: { createdAt: 'asc' },
      select: { reportId: true, kind: true, endsAt: true, liftedAt: true },
    });
    const sanctionBy = new Map(given.map(({ reportId, ...sanction }) => [reportId, sanction]));
    const withCityLabel = <T extends AccountStanding & { professional: { city: string; state: string } | null }>({
      professional,
      ...p
    }: T) => ({
      ...p,
      suspendedUntil: isSuspended(p) ? p.suspendedUntil : null,
      professional: professional && { city: cityLabel(professional.city, professional.state) },
    });
    // Never the image paths, only how many: they open through the logged, short-lived links below.
    return rows.map(({ photoPaths, workPhoto, workPhotoId: _, ...r }) => ({
      ...r,
      workPhoto: workPhoto && this.workPhotos.shown(workPhoto),
      photoCount: photoPaths.length,
      author: withCityLabel(r.author),
      target: withCityLabel(r.target),
      reportedByPeople: peopleBy.get(r.targetId) ?? 1,
      sanction: sanctionBy.get(r.id) ?? null,
    }));
  }

  /** Temporary links to the images of a report. They can show other people, so every opening is written to the history (LGPD). */
  async getReportPhotos(admin: AuthUser, id: string): Promise<{ urls: string[] }> {
    const report = await this.prisma.report.findUnique({ where: { id }, select: { targetId: true, photoPaths: true } });
    if (!report) throw new NotFoundException('Report not found');
    if (report.photoPaths.length === 0) throw new BadRequestException('This report has no images');
    await this.actions.record({
      admin,
      action: 'report.photos_opened',
      targetType: 'report',
      targetId: id,
      subjectId: report.targetId,
    });
    const urls = await Promise.all(report.photoPaths.map((p) => this.storage.createDownloadUrl(p, BusinessRules.DOCUMENT_URL_TTL_SECONDS)));
    return { urls };
  }

  /** Deletes the work photo a report is about from the person's profile. The report stays open: closing it is another step. */
  async deleteReportedWorkPhoto(admin: AuthUser, id: string): Promise<{ deleted: true }> {
    const files = await this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({ where: { id }, select: { targetId: true, workPhotoId: true } });
      if (!report?.workPhotoId) throw new NotFoundException('Photo not found');
      const files = await this.workPhotos.removeRow(tx, report.targetId, report.workPhotoId);
      await this.actions.record(
        { admin, action: 'report.work_photo_deleted', targetType: 'report', targetId: id, subjectId: report.targetId },
        tx,
      );
      return files;
    });
    await this.workPhotos.removeFiles(files);
    return { deleted: true };
  }

  /** Closes an open report: REVIEWED (something was done or it was checked) or DISMISSED (nothing wrong). */
  async closeReport(admin: AuthUser, id: string, dto: CloseReportDto) {
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({ where: { id } });
      if (!report) throw new NotFoundException('Report not found');
      const closed = await tx.report.updateMany({
        where: { id, status: 'OPEN' },
        data: { status: dto.status, reviewerId: admin.id, reviewedAt: new Date(), resolutionNote: dto.note },
      });
      if (closed.count === 0) throw new ConflictException('Report already closed');
      await this.actions.record(
        {
          admin,
          action: dto.status === 'REVIEWED' ? 'report.reviewed' : 'report.dismissed',
          targetType: 'report',
          targetId: id,
          subjectId: report.targetId,
          note: dto.note,
        },
        tx,
      );
      return tx.report.findUniqueOrThrow({ where: { id }, omit: { photoPaths: true } });
    });
  }

  /** The admin history, newest first. */
  listActions() {
    return this.actions.list();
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

  /** Daily: delete the document photos uploaded but never sent for review (the person stopped halfway). */
  async purgeUnsentVerificationFiles(): Promise<number> {
    const before = Date.now() - UNSENT_VERIFICATION_DAYS * 24 * 3600_000;
    let removed = 0;
    for (const user of await this.storage.list('private', 'verifications')) {
      for (const set of await this.storage.list('private', `verifications/${user.name}`)) {
        const folder = `verifications/${user.name}/${set.name}`;
        if (await this.prisma.verification.count({ where: { documentFrontPath: { startsWith: `${folder}/` } } })) continue;
        const files = await this.storage.list('private', folder);
        // Someone may be sending them right now.
        if (!files.length || files.some((f) => !f.createdAt || f.createdAt.getTime() > before)) continue;
        await this.storage.remove(
          'private',
          files.map((f) => `${folder}/${f.name}`),
        );
        removed += 1;
      }
    }
    return removed;
  }

  /** Daily: delete the images of a report some days after it was closed. The report itself stays. */
  async purgeClosedReportPhotos(): Promise<number> {
    const due = await this.prisma.report.findMany({
      where: {
        status: { not: 'OPEN' },
        photoPaths: { isEmpty: false },
        reviewedAt: { lte: new Date(Date.now() - REPORT_PHOTOS_RETENTION_DAYS * 24 * 3600_000) },
      },
      select: { id: true, photoPaths: true },
      take: 100,
    });
    for (const r of due) {
      await this.storage.remove('private', r.photoPaths);
      await this.prisma.report.update({ where: { id: r.id }, data: { photoPaths: [], photosDeletedAt: new Date() } });
    }
    return due.length;
  }
}

/** "Leopoldina, MG": the admin site shows the state, since many cities share a name. */
const cityLabel = (city: string, state: string) => `${city}, ${state}`;
