import type { BookingDetail, BookingSummary } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useBookings = (as: 'client' | 'professional') =>
  useQuery({ queryKey: keys.bookings(as), queryFn: () => api<BookingSummary[]>('/bookings', { query: { as } }) });

export const useBooking = (id: string) => useQuery({ queryKey: keys.booking(id), queryFn: () => api<BookingDetail>(`/bookings/${id}`) });

type Action = 'start' | 'done' | 'confirm' | 'cancel';

export function useBookingAction(id: string) {
  return useMutation({
    mutationFn: (action: Action) => api<BookingDetail>(`/bookings/${id}/${action}`, { method: 'POST' }),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.booking(id), data);
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

export function useReportIncident(id: string) {
  return useMutation({
    mutationFn: (type: 'NO_SHOW' | 'LATE') => api(`/bookings/${id}/incidents`, { method: 'POST', body: { type } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.booking(id) });
      // A no-show ends the service, which frees "Fazer pedido" in the chat.
      queryClient.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}

export function useSendReview(bookingId: string) {
  return useMutation({
    mutationFn: (body: { stars: number; comment?: string }) => api(`/bookings/${bookingId}/reviews`, { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.booking(bookingId) }),
  });
}
