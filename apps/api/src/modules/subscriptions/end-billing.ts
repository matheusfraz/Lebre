import type { AsaasService } from '../../integrations/asaas/asaas.service';

/** A person has one live subscription in Asaas; more than this means something else is wrong. */
const MAX_LEFT_BEHIND = 5;

/**
 * Ends everything Asaas would still charge this person: the subscription on the row and any other created for it whose
 * answer was lost (a timeout), which the row does not know about. Who never registered a way to pay has no Asaas
 * customer, so nothing is asked.
 */
export async function endBilling(
  asaas: AsaasService,
  subscription: { id: string; asaasSubscriptionId: string | null; asaasCustomerId: string | null },
): Promise<void> {
  if (subscription.asaasSubscriptionId) await asaas.cancelSubscription(subscription.asaasSubscriptionId);
  if (!subscription.asaasCustomerId) return;
  for (let i = 0; i < MAX_LEFT_BEHIND; i++) {
    const left = await asaas.findActiveSubscription(subscription.id);
    if (!left) return;
    await asaas.cancelSubscription(left.id);
  }
}
