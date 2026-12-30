import type { ActivateSubscriptionInput, PixCode, Subscription } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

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
  already_active: 'Você já escolheu essa forma de pagamento.',
  charge_in_progress: 'Seu cartão está sendo cobrado hoje. Tente trocar amanhã.',
  card_update_in_progress: 'A troca anterior ainda está sendo concluída. Aguarde 1 minuto e tente de novo.',
  method_unavailable: 'Essa forma de pagamento não está disponível agora.',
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

/** What the person reads when choosing Pix fails: the same codes, without speaking of a card. */
const PIX_ERROR_MESSAGES: Record<string, string> = {
  billing_rejected: 'Não foi possível gerar o Pix. Confira o CPF e os dados do seu perfil.',
  contact_required: 'Complete seu nome, e-mail e celular no perfil antes de escolher o Pix.',
  activation_in_progress: 'Estamos preparando seu Pix. Aguarde 2 minutos e tente de novo.',
  billing_unavailable: 'Não conseguimos confirmar com o Asaas agora. Aguarde 2 minutos e tente de novo.',
};

export function pixErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const message = error.code && (PIX_ERROR_MESSAGES[error.code] ?? ERROR_MESSAGES[error.code]);
    if (message) return message;
    if (error.status === 429) return 'Muitas tentativas. Tente de novo mais tarde.';
  }
  return 'Não foi possível escolher o Pix. Tente de novo em instantes.';
}

/** Pays the subscription by Pix from now on. Like the card, never retried automatically. */
export function useChoosePix() {
  return useMutation({
    mutationFn: (input: { cpf?: string }) => api<Subscription>('/subscriptions/me/pix', { method: 'POST', body: input }),
    retry: false,
    onSuccess: (subscription) => {
      queryClient.setQueryData(keys.subscription, subscription);
      queryClient.removeQueries({ queryKey: keys.pixCode });
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: keys.subscription }),
  });
}

/** How often the Pix screen looks for the payment while it is open. */
const PAYMENT_CHECK_MS = 5_000;

/**
 * The month's Pix code and whether it was paid. While the code is on the screen the subscription is read every few
 * seconds; coming back from the bank app asks for the code again, which makes the API check with Asaas.
 */
export function usePixCode() {
  const code = useQuery({ queryKey: keys.pixCode, queryFn: () => api<PixCode>('/subscriptions/me/pix'), staleTime: 0, gcTime: 0 });
  const waiting = !!code.data?.code;
  const subscription = useQuery({
    queryKey: keys.subscription,
    queryFn: () => api<Subscription>('/subscriptions/me'),
    enabled: waiting,
    staleTime: 0,
    refetchInterval: PAYMENT_CHECK_MS,
  });
  const { refetch } = code;
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => listener.remove();
  }, [refetch]);

  // Paid: the next Pix is another month's, whose code is not out yet. Only what was read after the code counts.
  const fresh = subscription.dataUpdatedAt > code.dataUpdatedAt ? subscription.data : undefined;
  const paid = code.data ? !code.data.code || fresh?.pix?.open === false : false;
  useEffect(() => {
    if (!paid) return;
    void queryClient.invalidateQueries({ queryKey: keys.me });
    void queryClient.invalidateQueries({ queryKey: keys.subscription, exact: true });
  }, [paid]);
  return { ...code, paid, nextDue: fresh?.pix ?? code.data?.due ?? null };
}

/** Cancels the subscription, card or Pix. The API keeps the free period or the month already paid (see `cancelSummary`). */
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
