import { Injectable } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import type { Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';

/**
 * Booked services that take a slot. The slot is free from the moment the professional finishes: neither waiting for the
 * client nor the client answering "Ainda não terminou" takes it back.
 */
export const TAKES_SLOT = { status: 'SCHEDULED', completedByProAt: null, notDoneAt: null } as const;

/**
 * Keeps the "Busy" status in sync with the booking cap (3, or 6 on the PLUS plan).
 * Runs inside the same transaction as the action that changed a booking.
 */
@Injectable()
export class CapacityService {
  /** Locks the profile row so two accepts cannot take the last slot at the same time. */
  async lock(professionalId: string, tx: Tx): Promise<void> {
    await RowLocks.professional(tx, professionalId);
  }

  async activeBookings(professionalId: string, tx: Tx): Promise<number> {
    return tx.booking.count({ where: { professionalId, ...TAKES_SLOT } });
  }

  async hasFreeSlot(professionalId: string, tx: Tx): Promise<boolean> {
    const profile = await tx.professionalProfile.findUniqueOrThrow({ where: { userId: professionalId } });
    return (await this.activeBookings(professionalId, tx)) < BusinessRules.BOOKING_CAP[profile.plan];
  }

  /** Busy at the cap (pending quotes paused); back to Available when a slot frees up. */
  async recompute(professionalId: string, tx: Tx): Promise<void> {
    const profile = await tx.professionalProfile.findUniqueOrThrow({ where: { userId: professionalId } });
    if (profile.status === 'SUSPENDED') return;

    const full = (await this.activeBookings(professionalId, tx)) >= BusinessRules.BOOKING_CAP[profile.plan];
    if (full && profile.status !== 'BUSY') {
      await tx.professionalProfile.update({ where: { userId: professionalId }, data: { status: 'BUSY' } });
      await tx.quote.updateMany({ where: { professionalId, status: 'SENT' }, data: { status: 'PAUSED' } });
    } else if (!full && profile.status === 'BUSY') {
      await tx.professionalProfile.update({ where: { userId: professionalId }, data: { status: 'AVAILABLE' } });
      await tx.quote.updateMany({
        where: { professionalId, status: 'PAUSED', order: { status: { in: ['OPEN', 'NEGOTIATING'] } } },
        data: { status: 'SENT' },
      });
    }
  }
}
