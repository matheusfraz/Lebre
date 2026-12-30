import type { AvailableOrder, BookingDetail, MyQuote, NearbyOrdersCount, Quote } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, apiAll } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useQuotes = (orderId: string, enabled = true) =>
  useQuery({ queryKey: keys.quotes(orderId), queryFn: () => api<Quote[]>(`/orders/${orderId}/quotes`), enabled });

/** Professional side: orders released to me (by wave or direct). */
export const useAvailableOrders = (enabled = true) =>
  useQuery({
    queryKey: keys.availableOrders,
    queryFn: () => apiAll<AvailableOrder>('/orders/available'),
    enabled,
  });

/** Professional side: how many orders came up in my city lately, for who has no subscription. */
export const useNearbyOrdersCount = (enabled: boolean) =>
  useQuery({ queryKey: keys.nearbyCount, queryFn: () => api<NearbyOrdersCount>('/orders/nearby-count'), enabled });

/** Professional side: quotes I sent, with their order. */
export const useMyQuotes = (enabled = true) =>
  useQuery({ queryKey: keys.myQuotes, queryFn: () => api<MyQuote[]>('/quotes/mine'), enabled });

export function useSendQuote(orderId: string) {
  return useMutation({
    mutationFn: (body: { amountCents: number; message?: string; starts: string[] }) =>
      api<Quote>(`/orders/${orderId}/quotes`, { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.availableOrders });
      void queryClient.invalidateQueries({ queryKey: keys.myQuotes });
      void queryClient.invalidateQueries({ queryKey: keys.order(orderId) });
    },
  });
}

/** The professional takes back a quote the client has not answered. */
export function useWithdrawQuote(orderId: string) {
  return useMutation({
    mutationFn: (quoteId: string) => api<Quote>(`/quotes/${quoteId}/withdraw`, { method: 'POST' }),
    // Also when it fails: the client may have answered it a moment ago.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: keys.availableOrders });
      void queryClient.invalidateQueries({ queryKey: keys.myQuotes });
      void queryClient.invalidateQueries({ queryKey: keys.order(orderId) });
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
      void queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}

/** Chooses a quote for one of its days and hours: the service is booked for it. */
export function useAcceptQuote(orderId: string) {
  return useMutation({
    mutationFn: ({ quoteId, start }: { quoteId: string; start: string }) =>
      api<BookingDetail>(`/quotes/${quoteId}/accept`, { method: 'POST', body: { start } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.quotes(orderId) });
      void queryClient.invalidateQueries({ queryKey: keys.order(orderId) });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      // The accepted quote is posted in the chat with the professional.
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
      void queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}

/** "Não gostei de nenhum": refuses every quote of a full order, which looks for others. */
export function useDismissQuotes(orderId: string) {
  return useMutation({
    mutationFn: () => api<{ dismissed: number }>(`/orders/${orderId}/quotes/dismiss`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.quotes(orderId) });
      void queryClient.invalidateQueries({ queryKey: keys.order(orderId) });
      void queryClient.invalidateQueries({ queryKey: keys.myOrders });
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
      void queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}

/** The no to the quote of a direct order. */
export function useRejectQuote(orderId: string) {
  return useMutation({
    mutationFn: (quoteId: string) => api<Quote>(`/quotes/${quoteId}/reject`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.quotes(orderId) });
      void queryClient.invalidateQueries({ queryKey: keys.order(orderId) });
      void queryClient.invalidateQueries({ queryKey: keys.myOrders });
      // The rejected quote is posted in the chat, and a direct order stops blocking a new one.
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
      void queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}
