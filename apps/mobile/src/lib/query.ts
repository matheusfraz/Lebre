import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { ApiError } from './api';

const STOPPED = ['account_banned', 'account_suspended', 'account_deleted'];

/** The API refused because the account was suspended, banned or deleted: `me` says it, and the app shows it (deleted: signs out). */
function onAccountStopped(error: Error) {
  if (error instanceof ApiError && error.code && STOPPED.includes(error.code)) void queryClient.invalidateQueries({ queryKey: keys.me });
}

export const queryClient: QueryClient = new QueryClient({
  // `me` itself answers this way to a banned account: reading it again then would never end.
  queryCache: new QueryCache({ onError: (error, query) => query.queryKey[0] !== keys.me[0] && onAccountStopped(error) }),
  mutationCache: new MutationCache({ onError: onAccountStopped }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
});

// Back to the app from the background: what is on screen is read again if it is old. React Query only knows how to
// notice this in a browser.
if (Platform.OS !== 'web') AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

/** Query keys shared by hooks, mutations and realtime invalidation. */
export const keys = {
  me: ['me'] as const,
  categories: ['categories'] as const,
  addresses: ['addresses'] as const,
  selectedAddress: (userId: string) => ['addresses', 'selected', userId] as const,
  myReviews: ['reviews', 'mine'] as const,
  publicProfile: (id: string) => ['users', id, 'profile'] as const,
  professionals: (params: object) => ['professionals', params] as const,
  professionalsByName: (q: string) => ['professionals', 'by-name', q] as const,
  cities: (q: string) => ['cities', q] as const,
  professional: (id: string) => ['professional', id] as const,
  myProfessional: ['professional', 'me'] as const,
  favorites: ['favorites'] as const,
  myOrders: ['orders', 'mine'] as const,
  availableOrders: ['orders', 'available'] as const,
  nearbyCount: ['orders', 'nearby-count'] as const,
  order: (id: string) => ['order', id] as const,
  quotes: (orderId: string) => ['quotes', orderId] as const,
  myQuotes: ['quotes', 'mine'] as const,
  bookings: (as: 'client' | 'professional') => ['bookings', as] as const,
  bookingsWith: (as: 'client' | 'professional', userId: string) => ['bookings', as, userId] as const,
  booking: (id: string) => ['booking', id] as const,
  conversations: ['conversations'] as const,
  messages: (id: string) => ['messages', id] as const,
  notifications: ['notifications'] as const,
  subscription: ['subscription'] as const,
  pixCode: ['subscription', 'pix'] as const,
  myReports: ['users', 'me', 'reports'] as const,
  myFeedback: ['feedback', 'me'] as const,
  blockedUsers: ['users', 'me', 'blocks'] as const,
  legal: (document: string) => ['legal', document] as const,
};
