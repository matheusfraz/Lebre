import type { Address, Plan, Subscription } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useAddresses = () => useQuery({ queryKey: keys.addresses, queryFn: () => api<Address[]>('/users/me/addresses') });

export function useCreateAddress() {
  return useMutation({
    mutationFn: (body: Omit<Address, 'id' | 'zipCode'> & { zipCode?: string }) => api<Address>('/users/me/addresses', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.addresses }),
  });
}

export function useUpdateMe() {
  return useMutation({
    mutationFn: (body: { name?: string }) => api('/users/me', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
  });
}

export const useSubscription = (enabled: boolean) =>
  useQuery({ queryKey: keys.subscription, queryFn: () => api<Subscription>('/subscriptions/me'), enabled });

export function useChangePlan() {
  return useMutation({
    mutationFn: (plan: Plan) => api<Subscription>('/subscriptions/me/plan', { method: 'PATCH', body: { plan } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.subscription });
      queryClient.invalidateQueries({ queryKey: keys.me });
    },
  });
}
