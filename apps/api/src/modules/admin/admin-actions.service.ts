import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService, type Tx } from '../../database/prisma.service';

export type AdminActionType =
  | 'verification.files_opened'
  | 'verification.approved'
  | 'verification.rejected'
  | 'report.photos_opened'
  | 'report.work_photo_deleted'
  | 'report.reviewed'
  | 'report.dismissed'
  | 'account.warned'
  | 'account.suspended'
  | 'account.banned'
  | 'account.sanction_lifted';

export interface AdminActionInput {
  admin: AuthUser;
  action: AdminActionType;
  targetType: 'verification' | 'report' | 'user';
  targetId: string;
  /** The user the action is about. */
  subjectId?: string;
  note?: string;
}

/** The admin history (table admin_actions): only ever inserted into, never changed or deleted. */
@Injectable()
export class AdminActionsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Writes one line. Inside a transaction (`tx`), it is saved only if the action itself is. */
  async record(input: AdminActionInput, tx?: Tx): Promise<void> {
    await (tx ?? this.prisma).adminAction.create({
      data: {
        adminId: input.admin.id,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        subjectId: input.subjectId,
        note: input.note,
      },
    });
  }

  /** The last 200 lines, newest first, with the names of the admin and of the person concerned. */
  async list() {
    const rows = await this.prisma.adminAction.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
    const ids = [...new Set(rows.flatMap((r) => [r.adminId, r.subjectId]).filter((id): id is string => !!id))];
    const users = await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows.map((r) => ({
      ...r,
      admin: byId.get(r.adminId) ?? null,
      subject: r.subjectId ? (byId.get(r.subjectId) ?? null) : null,
    }));
  }
}
