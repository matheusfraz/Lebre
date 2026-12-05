/** Subset of the Asaas payment webhook body that the API uses. */
export interface AsaasWebhookDto {
  id?: string;
  event: string;
  payment?: {
    id: string;
    subscription?: string;
    value: number;
    status: string;
    dueDate?: string;
    paymentDate?: string | null;
    confirmedDate?: string | null;
  };
}
