import type { BookingDetail, BookingSummary } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useBookings = (as: 'client' | 'professional') =>
  useQuery({ queryKey: keys.bookings(as), queryFn: () => api<BookingSummary[]>('/bookings', { query: { as, pageSize: 100 } }) });

export const useBooking = (id: string) => useQuery({ queryKey: keys.booking(id), queryFn: () => api<BookingDetail>(`/bookings/${id}`) });

/** `done` and `confirm` finish it (professional, client); `not-done` and `contest` are their answers to the other side. */
type Action = 'done' | 'confirm' | 'not-done' | 'contest';

/**
 * The actions answer with the booking alone, without the people, the order or the quote the service screen shows.
 * So the answer is never stored as the service: it is read again, and the button stays loading until it arrives.
 */
function refreshBooking(id: string) {
  void queryClient.invalidateQueries({ queryKey: ['bookings'] });
  // The order follows its service: a cancelled or missed one may open it again.
  for (const queryKey of [['orders'], ['order'], ['quotes']]) void queryClient.invalidateQueries({ queryKey });
  // The service card in the chat and the "Fazer pedido" lock follow the booking.
  void queryClient.invalidateQueries({ queryKey: keys.conversations });
  return queryClient.invalidateQueries({ queryKey: keys.booking(id) });
}

export function useBookingAction(id: string) {
  return useMutation({
    mutationFn: (action: Action) => api(`/bookings/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => refreshBooking(id),
  });
}

/** Cancel a booked service. The reason is required and a client cancellation stays in their history. */
export function useCancelBooking(id: string) {
  return useMutation({
    mutationFn: (reason: string) => api(`/bookings/${id}/cancel`, { method: 'POST', body: { reason } }),
    onSuccess: () => refreshBooking(id),
  });
}

export function useReportIncident(id: string) {
  return useMutation({
    mutationFn: (type: 'NO_SHOW' | 'LATE') => api(`/bookings/${id}/incidents`, { method: 'POST', body: { type } }),
    onSuccess: () => refreshBooking(id),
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
