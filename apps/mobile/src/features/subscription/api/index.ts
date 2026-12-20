import type { ActivateSubscriptionInput, Subscription } from '@lebre/shared';
import { useMutation } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export { useChangePlan, useSubscription } from '@/features/profile/api';

/** What the person reads when the card registration fails, by the API's `code`. */
const ERROR_MESSAGES: Record<string, string> = {
  card_declined: 'O cartão foi recusado pelo banco. Confira os dados ou use outro cartão.',
  billing_rejected: 'Não foi possível cadastrar este cartão. Confira os dados ou use outro cartão.',
  card_expired: 'Este cartão está vencido.',
  card_expires_before_first_charge: 'Este cartão vence antes da primeira cobrança. Use um cartão com validade maior.',
  cpf_required: 'Informe o seu CPF.',
  invalid_cpf: 'Confira o seu CPF.',
  invalid_holder_cpf: 'Confira o CPF do titular do cartão.',
  cpf_in_use: 'Este CPF já está ligado a outra conta do Lebre. Fale com o suporte.',
  cpf_mismatch: 'Este CPF é diferente do que você já cadastrou.',
  address_required: 'Cadastre um endereço com CEP no seu perfil antes do cartão.',
  contact_required: 'Cadastre seu e-mail e celular no perfil antes do cartão.',
  already_active: 'Seu cartão já está cadastrado.',
  activation_in_progress:
    'Estamos confirmando seu cartão com o banco. Aguarde 2 minutos e veja se já ficou pronto antes de tentar de novo.',
  billing_unavailable:
    'Não conseguimos confirmar com o banco agora. Aguarde 2 minutos e veja se o cartão já ficou cadastrado antes de tentar de novo.',
};

/** Message in Portuguese for an error of the card registration. */
export function activationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code && ERROR_MESSAGES[error.code]) return ERROR_MESSAGES[error.code];
    if (error.status === 400) return 'Confira os dados do cartão.';
    if (error.status === 429) return 'Muitas tentativas. Tente de novo mais tarde.';
  }
  return 'Não foi possível cadastrar o cartão. Tente de novo em instantes.';
}

/**
 * Registers the card for the subscription. The card is sent once, in this request; the screen clears it
 * after. Never retried automatically: a repeated card request is the API's call to make, not the app's.
 */
export function useActivateSubscription() {
  return useMutation({
    mutationFn: (input: ActivateSubscriptionInput) => api<Subscription>('/subscriptions/me/activate', { method: 'POST', body: input }),
    retry: false,
    onSuccess: (subscription) => {
      queryClient.setQueryData(keys.subscription, subscription);
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
    onError: (error) => {
      // Whatever happened, the subscription may have changed (e.g. registered by an earlier attempt).
      if (error instanceof ApiError && (error.code === 'already_active' || error.status >= 500)) {
        void queryClient.invalidateQueries({ queryKey: keys.subscription });
      }
    },
  });
}

/** Cancels the card subscription. The API keeps the free period or the month already paid (see `cancelSummary`). */
export function useCancelSubscription() {
  return useMutation({
    mutationFn: () => api<Subscription>('/subscriptions/me/cancel', { method: 'POST' }),
    retry: false,
    onSuccess: (subscription) => {
      queryClient.setQueryData(keys.subscription, subscription);
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
  });
}
