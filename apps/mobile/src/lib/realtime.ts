import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { env } from './env';
import { keys, queryClient } from './query';
import { getAccessToken } from './supabase';

/** Everything the events below keep up to date. */
const LIVE = [['orders'], ['order'], ['quotes'], ['bookings'], ['booking'], keys.conversations, ['messages'], keys.notifications];

/** Where ratings and services done show. */
const RATINGS = [keys.myReviews, ['professional'], ['professionals'], ['users'], keys.favorites];

/**
 * Connects to the API Socket.IO gateway while signed in and refreshes the affected
 * screens when something changes (new quote, booking update, new message).
 */
export function useRealtime(enabled: boolean) {
  useEffect(() => {
    if (!enabled || env.demo) return;
    let active = true;
    let socket: ReturnType<typeof io> | null = null;

    // The server closes the socket when the token expires. A function here makes every
    // (re)connection send the current token, which Supabase keeps refreshed.
    let serverCloses: number[] = [];

    void getAccessToken().then((token) => {
      if (!active || !token) return;
      socket = io(env.apiUrl, {
        auth: (cb) => {
          void getAccessToken().then((fresh) => cb({ token: fresh ?? '' }));
        },
        transports: ['websocket'],
      });

      // What happened while the connection was down (phone locked, Wi-Fi lost) sent no event here: read it all again.
      let connectedBefore = false;
      socket.on('connect', () => {
        if (connectedBefore) for (const queryKey of [...LIVE, ...RATINGS]) void queryClient.invalidateQueries({ queryKey });
        connectedBefore = true;
      });

      // Socket.IO does not reconnect by itself after a server-side close: reconnect,
      // but give up after 3 closes in a minute (account deleted or session revoked).
      socket.on('disconnect', (reason) => {
        if (!active || reason !== 'io server disconnect') return;
        const now = Date.now();
        serverCloses = [...serverCloses.filter((t) => now - t < 60_000), now];
        if (serverCloses.length <= 3) setTimeout(() => active && socket?.connect(), 1000 * serverCloses.length);
      });

      socket.on('quote.created', ({ orderId }: { orderId: string }) => {
        void queryClient.invalidateQueries({ queryKey: keys.quotes(orderId) });
        void queryClient.invalidateQueries({ queryKey: keys.myOrders });
      });
      socket.on('quote.updated', () => {
        for (const queryKey of [['quotes'], ['order'], ['orders'], ['bookings']]) void queryClient.invalidateQueries({ queryKey });
      });
      socket.on('booking.updated', ({ bookingId }: { bookingId: string }) => {
        void queryClient.invalidateQueries({ queryKey: keys.booking(bookingId) });
        // It also comes with a review: the new rating and services done show on the profiles and cards.
        for (const queryKey of RATINGS) void queryClient.invalidateQueries({ queryKey });
        // Its order moves with it: in progress, completed, cancelled or open again.
        for (const queryKey of [['bookings'], ['order'], ['orders'], ['quotes'], keys.conversations])
          void queryClient.invalidateQueries({ queryKey });
      });
      // Warned, suspended, banned, or one of these undone: orders and quotes of mine may have closed with it.
      socket.on('account.updated', () => {
        for (const queryKey of [keys.me, ...LIVE, ...RATINGS]) void queryClient.invalidateQueries({ queryKey });
      });
      socket.on('notification.created', () => queryClient.invalidateQueries({ queryKey: keys.notifications }));
      socket.on('order.available', () => queryClient.invalidateQueries({ queryKey: keys.availableOrders }));
      socket.on('message.created', ({ conversationId, orderId }: { conversationId: string; orderId?: string | null }) => {
        // Every step of an order (quote sent or rejected, refused, cancelled, accepted) is posted in the chat with its order:
        // the order screen and the lists follow it too.
        if (orderId) {
          void queryClient.invalidateQueries({ queryKey: keys.order(orderId) });
          void queryClient.invalidateQueries({ queryKey: ['orders'] });
          void queryClient.invalidateQueries({ queryKey: ['quotes'] });
        }
        void queryClient.invalidateQueries({ queryKey: keys.messages(conversationId) });
        void queryClient.invalidateQueries({ queryKey: keys.conversations });
      });
    });

    return () => {
      active = false;
      socket?.disconnect();
    };
  }, [enabled]);
}
