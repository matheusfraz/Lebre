import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { env } from './env';
import { keys, queryClient } from './query';
import { getAccessToken } from './supabase';

/**
 * Connects to the API Socket.IO gateway while signed in and refreshes the affected
 * screens when something changes (new quote, booking update, new message).
 */
export function useRealtime(enabled: boolean) {
  useEffect(() => {
    if (!enabled || env.demo) return;
    let active = true;
    let socket: ReturnType<typeof io> | null = null;

    getAccessToken().then((token) => {
      if (!active || !token) return;
      socket = io(env.apiUrl, { auth: { token }, transports: ['websocket'] });

      socket.on('quote.created', ({ orderId }: { orderId: string }) => {
        queryClient.invalidateQueries({ queryKey: keys.quotes(orderId) });
        queryClient.invalidateQueries({ queryKey: keys.myOrders });
      });
      socket.on('quote.updated', () => {
        queryClient.invalidateQueries({ queryKey: ['quotes'] });
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['bookings'] });
      });
      socket.on('booking.updated', ({ bookingId }: { bookingId: string }) => {
        queryClient.invalidateQueries({ queryKey: keys.booking(bookingId) });
        queryClient.invalidateQueries({ queryKey: ['bookings'] });
      });
      socket.on('order.available', () => queryClient.invalidateQueries({ queryKey: keys.availableOrders }));
      socket.on('message.created', ({ conversationId }: { conversationId: string }) => {
        queryClient.invalidateQueries({ queryKey: keys.messages(conversationId) });
        queryClient.invalidateQueries({ queryKey: keys.conversations });
      });
    });

    return () => {
      active = false;
      socket?.disconnect();
    };
  }, [enabled]);
}
