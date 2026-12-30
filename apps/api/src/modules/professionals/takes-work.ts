import { ForbiddenException } from '@nestjs/common';
import type { Tx } from '../../database/prisma.service';
import { inGoodStanding, standingFields } from '../sanctions/account-standing';
import { standingSelect, subscriptionInGoodStanding } from '../subscriptions/standing';

/**
 * Whether a professional takes new work (quotes, direct orders): verified by the admin, not suspended
 * or banned, and with the subscription in good standing. A paused professional (free period over without a card, card refused
 * after Asaas's retries, cancelled and the paid month over) still finishes what they already had; only new work stops.
 */
export async function takesNewWork(tx: Pick<Tx, 'professionalProfile'>, userId: string): Promise<boolean> {
  const profile = await tx.professionalProfile.findUnique({
    where: { userId },
    select: { verifiedAt: true, subscription: { select: standingSelect }, user: { select: standingFields } },
  });
  return !!profile?.verifiedAt && inGoodStanding(profile.user) && subscriptionInGoodStanding(profile.subscription);
}

/**
 * A direct order sent to this professional. It is only created while they take new work, so one still waiting for
 * an answer came before any pause: they can see it, quote it or refuse it within its deadline, so the client is not
 * left without an answer.
 */
export const isDirectTo = (order: { type: string; targetProfessionalId: string | null }, professionalId: string): boolean =>
  order.type === 'DIRECT' && order.targetProfessionalId === professionalId;

/** Refuses new work to a professional not verified yet or paused (see `takesNewWork`). The message is shown in the app. */
export async function assertTakesNewWork(tx: Pick<Tx, 'professionalProfile'>, userId: string): Promise<void> {
  if (await takesNewWork(tx, userId)) return;
  throw new ForbiddenException({
    message: 'Seu perfil de profissional não está ativo: ele precisa estar verificado e com a assinatura em dia.',
    code: 'professional_not_active',
  });
}
