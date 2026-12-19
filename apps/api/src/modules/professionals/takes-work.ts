import { ForbiddenException } from '@nestjs/common';
import type { Tx } from '../../database/prisma.service';
import { subscriptionInGoodStanding } from '../subscriptions/standing';

/**
 * Whether a professional takes new work (quotes, direct orders): verified by the admin and with the
 * subscription in good standing. A paused professional (free period over without a card, card refused
 * after Asaas's retries) still finishes the services already booked; only new work stops.
 */
export async function takesNewWork(tx: Pick<Tx, 'professionalProfile'>, userId: string): Promise<boolean> {
  const profile = await tx.professionalProfile.findUnique({
    where: { userId },
    select: { verifiedAt: true, subscription: { select: { status: true, trialEndsAt: true, overdueSince: true } } },
  });
  return !!profile?.verifiedAt && subscriptionInGoodStanding(profile.subscription);
}

/** Refuses new work to a professional not verified yet or paused (see `takesNewWork`). The message is shown in the app. */
export async function assertTakesNewWork(tx: Pick<Tx, 'professionalProfile'>, userId: string): Promise<void> {
  if (await takesNewWork(tx, userId)) return;
  throw new ForbiddenException({
    message: 'Seu perfil de profissional não está ativo: ele precisa estar verificado e com a assinatura em dia.',
    code: 'professional_not_active',
  });
}
