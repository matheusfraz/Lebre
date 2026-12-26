import type { Category, OrderDetail, OrderSummary, OrderType } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, uploadPhoto } from '@/lib/api';
import { env } from '@/lib/env';
import { keys, queryClient } from '@/lib/query';

export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => api<Category[]>('/categories'), staleTime: 60 * 60_000 });

export const useMyOrders = () =>
  useQuery({ queryKey: keys.myOrders, queryFn: () => api<OrderSummary[]>('/orders', { query: { pageSize: 100 } }) });

export const useOrder = (id: string, enabled = true) =>
  useQuery({ queryKey: keys.order(id), queryFn: () => api<OrderDetail>(`/orders/${id}`), enabled });

export interface NewOrder {
  type: OrderType;
  targetProfessionalId?: string;
  categoryId: string;
  addressId: string;
  description: string;
  /** Until when the client wants it, in days from today. Undefined: as soon as possible. */
  startWithinDays?: number;
  photoUris: string[];
}

export function useCreateOrder() {
  return useMutation({
    mutationFn: async ({ photoUris, ...order }: NewOrder) => {
      const photoPaths: string[] = [];
      for (const uri of photoUris) {
        photoPaths.push(await uploadPhoto('/orders/photos/upload-url', uri));
      }
      // Demo mode has no storage, so it keeps the local picks to show them back.
      const demoPhotoUris = env.demo ? photoUris : undefined;
      return api<OrderDetail>('/orders', { method: 'POST', body: { ...order, photoPaths, demoPhotoUris } });
    },
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: keys.myOrders });
      // A direct order is also posted as a card in the chat with the professional.
      if (order.type === 'DIRECT') {
        void queryClient.invalidateQueries({ queryKey: keys.conversations });
        void queryClient.invalidateQueries({ queryKey: ['messages'] });
      }
    },
  });
}

function orderAction(action: 'reopen' | 'demand-alert') {
  return () =>
    useMutation({
      mutationFn: (id: string) => api<OrderDetail>(`/orders/${id}/${action}`, { method: 'POST' }),
      onSuccess: (_data, id) => {
        void queryClient.invalidateQueries({ queryKey: keys.myOrders });
        void queryClient.invalidateQueries({ queryKey: keys.conversations });
        // The button stays loading until the screen has the order as it is now.
        return queryClient.invalidateQueries({ queryKey: keys.order(id) });
      },
    });
}

/** The reason stays in the chat with the professionals of the order. */
export function useCancelOrder() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api<OrderDetail>(`/orders/${id}/cancel`, { method: 'POST', body: { reason } }),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: keys.order(id) });
      void queryClient.invalidateQueries({ queryKey: keys.myOrders });
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
      void queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}
/** The professional a direct order was sent to refuses it; the reason stays in the chat with the client. */
export function useDeclineOrder() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api<OrderDetail>(`/orders/${id}/decline`, { method: 'POST', body: { reason } }),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: keys.order(id) });
      void queryClient.invalidateQueries({ queryKey: keys.availableOrders });
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
      void queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}
/** An order that ended without a service: the same one goes to every professional of the category in the city. */
export const useReopenOrder = orderAction('reopen');
export const useDemandAlert = orderAction('demand-alert');
