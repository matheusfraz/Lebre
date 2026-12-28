import type { BookingDetail, BookingSummary } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useBookings = (as: 'client' | 'professional') =>
  useQuery({ queryKey: keys.bookings(as), queryFn: () => api<BookingSummary[]>('/bookings', { query: { as, pageSize: 100 } }) });

/** The services with one person, for the chat with them. `as`: my side of them. */
export const useBookingsWith = (as: 'client' | 'professional', userId?: string) =>
  useQuery({
    queryKey: keys.bookingsWith(as, userId ?? ''),
    queryFn: () => api<BookingSummary[]>('/bookings', { query: { as, withUserId: userId, pageSize: 100 } }),
    enabled: !!userId,
  });

export const useBooking = (id: string) => useQuery({ queryKey: keys.booking(id), queryFn: () => api<BookingDetail>(`/bookings/${id}`) });

/** `done` and `confirm` finish it (professional, client); `not-done` is the client's answer to a professional who finished. */
type Action = 'done' | 'confirm' | 'not-done';

/**
 * The actions answer with the booking alone, without the people, the order or the quote the service screen shows.
 * So the answer is never stored as the service: it is read again, and the button stays loading until it arrives.
 */
function refreshBooking(id: string) {
  void queryClient.invalidateQueries({ queryKey: ['bookings'] });
  // The order follows its service: a cancelled one ends it too.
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

/** The professional types the client's code: the service is under way for both. */
export function useStartBooking(id: string) {
  return useMutation({
    mutationFn: (code: string) => api(`/bookings/${id}/start`, { method: 'POST', body: { code } }),
    onSuccess: () => refreshBooking(id),
  });
}

/** Either side, with a reason. */
export function useCancelBooking(id: string) {
  return useMutation({
    mutationFn: (reason: string) => api(`/bookings/${id}/cancel`, { method: 'POST', body: { reason } }),
    onSuccess: () => refreshBooking(id),
  });
}

/** The client's review also completes a service that waited for their answer. */
export function useSendReview(bookingId: string) {
  return useMutation({
    mutationFn: (body: { stars: number; comment?: string }) => api(`/bookings/${bookingId}/reviews`, { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.myReviews });
      return refreshBooking(bookingId);
    },
  });
}
