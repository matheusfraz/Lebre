import type { BookingDetail, BookingSummary } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useBookings = (as: 'client' | 'professional') =>
  useQuery({ queryKey: keys.bookings(as), queryFn: () => api<BookingSummary[]>('/bookings', { query: { as, pageSize: 100 } }) });

export const useBooking = (id: string) => useQuery({ queryKey: keys.booking(id), queryFn: () => api<BookingDetail>(`/bookings/${id}`) });

type Action = 'start' | 'done' | 'confirm';

export function useBookingAction(id: string) {
  return useMutation({
    mutationFn: (action: Action) => api<BookingDetail>(`/bookings/${id}/${action}`, { method: 'POST' }),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.booking(id), data);
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      // The service card in the chat and the "Fazer pedido" lock follow the booking.
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}

/** Cancel a booked service. The reason is required and a client cancellation stays in their history. */
export function useCancelBooking(id: string) {
  return useMutation({
    mutationFn: (reason: string) => api<BookingDetail>(`/bookings/${id}/cancel`, { method: 'POST', body: { reason } }),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.booking(id), data);
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}

export function useReportIncident(id: string) {
  return useMutation({
    mutationFn: (type: 'NO_SHOW' | 'LATE') => api(`/bookings/${id}/incidents`, { method: 'POST', body: { type } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.booking(id) });
      // A no-show ends the service, which frees "Fazer pedido" in the chat.
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}

export function useSendReview(bookingId: string) {
  return useMutation({
    mutationFn: (body: { stars: number; comment?: string }) => api(`/bookings/${bookingId}/reviews`, { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.booking(bookingId) });
      // A blind review about me may show now that I reviewed too.
      void queryClient.invalidateQueries({ queryKey: keys.myReviews });
    },
  });
}
