/**
 * Subset of the Asaas webhook body that the API uses (https://docs.asaas.com/docs/about-webhooks).
 * Not validated by the global ValidationPipe on purpose: Asaas adds fields over time, and a 400 would
 * pause its queue. SubscriptionsService checks the fields it reads.
 */
export interface AsaasWebhookDto {
  /** Event id (evt_...), the same when Asaas sends the event again. */
  id: string;
  event: string;
  payment?: {
    id: string;
    customer?: string;
    subscription?: string;
    /** Our subscription id, copied by Asaas from the subscription to its charges. */
    externalReference?: string | null;
    value: number;
    status: string;
    dueDate?: string;
    paymentDate?: string | null;
    confirmedDate?: string | null;
  };
  subscription?: {
    id: string;
    customer?: string;
    status?: string;
  };
}
