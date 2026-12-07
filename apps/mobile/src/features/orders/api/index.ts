import type { Category, OrderDetail, OrderSummary, OrderType, UploadUrl, Urgency } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, uploadToSignedUrl } from '@/lib/api';
import { env } from '@/lib/env';
import { keys, queryClient } from '@/lib/query';

export const useCategories = () => useQuery({ queryKey: keys.categories, queryFn: () => api<Category[]>('/categories'), staleTime: 60 * 60_000 });

export const useMyOrders = () => useQuery({ queryKey: keys.myOrders, queryFn: () => api<OrderSummary[]>('/orders') });

export const useOrder = (id: string) => useQuery({ queryKey: keys.order(id), queryFn: () => api<OrderDetail>(`/orders/${id}`) });

export interface NewOrder {
  type: OrderType;
  targetProfessionalId?: string;
  categoryId: string;
  addressId: string;
  description: string;
  urgency: Urgency;
  photoUris: string[];
}

export function useCreateOrder() {
  return useMutation({
    mutationFn: async ({ photoUris, ...order }: NewOrder) => {
      const photoPaths: string[] = [];
      for (const uri of photoUris) {
        const { path, uploadUrl } = await api<UploadUrl>('/orders/photos/upload-url', { method: 'POST' });
        await uploadToSignedUrl(uploadUrl, uri);
        photoPaths.push(path);
      }
      // Demo mode has no storage, so it keeps the local picks to show them back.
      const demoPhotoUris = env.demo ? photoUris : undefined;
      return api<OrderDetail>('/orders', { method: 'POST', body: { ...order, photoPaths, demoPhotoUris } });
    },
    onSuccess: (order) => {
      queryClient.invalidateQueries({ queryKey: keys.myOrders });
      // A direct order is also posted as a card in the chat with the professional.
      if (order.type === 'DIRECT') {
        queryClient.invalidateQueries({ queryKey: keys.conversations });
        queryClient.invalidateQueries({ queryKey: ['messages'] });
      }
    },
  });
}

function orderAction(action: 'renew' | 'demand-alert' | 'open-to-all') {
  return () =>
    useMutation({
      mutationFn: (id: string) => api<OrderDetail>(`/orders/${id}/${action}`, { method: 'POST' }),
      onSuccess: (_data, id) => {
        queryClient.invalidateQueries({ queryKey: keys.order(id) });
        queryClient.invalidateQueries({ queryKey: keys.myOrders });
        queryClient.invalidateQueries({ queryKey: keys.conversations });
      },
    });
}

/** The reason stays in the chat with the professionals of the order. */
export function useCancelOrder() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api<OrderDetail>(`/orders/${id}/cancel`, { method: 'POST', body: { reason } }),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: keys.order(id) });
      queryClient.invalidateQueries({ queryKey: keys.myOrders });
      queryClient.invalidateQueries({ queryKey: keys.conversations });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}
/** The professional a direct order was sent to refuses it; the reason stays in the chat with the client. */
export function useDeclineOrder() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api<OrderDetail>(`/orders/${id}/decline`, { method: 'POST', body: { reason } }),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: keys.order(id) });
      queryClient.invalidateQueries({ queryKey: keys.availableOrders });
      queryClient.invalidateQueries({ queryKey: keys.conversations });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
  });
}
export const useRenewOrder = orderAction('renew');
export const useDemandAlert = orderAction('demand-alert');
/** Direct order not answered in time: send it to every professional. */
export const useOpenToAll = orderAction('open-to-all');
