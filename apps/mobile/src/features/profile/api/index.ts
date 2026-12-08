import type { Address, CepAddress, MyReviews, Plan, Subscription, UploadUrl } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, api, uploadToSignedUrl } from '@/lib/api';
import { env } from '@/lib/env';
import { keys, queryClient } from '@/lib/query';

export const useAddresses = () => useQuery({ queryKey: keys.addresses, queryFn: () => api<Address[]>('/users/me/addresses') });

/** Street, neighborhood and city come from the CEP; street and neighborhood are sent only when the CEP has none. */
export interface NewAddress {
  zipCode: string;
  number: string;
  complement?: string;
  street?: string;
  neighborhood?: string;
  label?: string;
  latitude: number;
  longitude: number;
}

/** Street, neighborhood and city of a CEP (8 digits). Null when the CEP does not exist. */
export async function lookupCep(digits: string): Promise<CepAddress | null> {
  try {
    return await api<CepAddress>(`/users/me/addresses/cep/${digits}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export function useCreateAddress() {
  return useMutation({
    mutationFn: (body: NewAddress) => api<Address>('/users/me/addresses', { method: 'POST', body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.addresses });
      // The first address completes the sign-up (`me.onboarded`).
      queryClient.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useDeleteAddress() {
  return useMutation({
    mutationFn: (id: string) => api(`/users/me/addresses/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.addresses }),
  });
}

/** Reviews other people left about me, as a client or as a professional. */
export const useMyReviews = () => useQuery({ queryKey: keys.myReviews, queryFn: () => api<MyReviews>('/users/me/reviews') });

export function useUpdateMe() {
  return useMutation({
    mutationFn: (body: { name?: string; email?: string }) => api('/users/me', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
  });
}

/** Uploads a picked photo and makes it the profile photo. The API removes the previous one. */
export function useUpdatePhoto() {
  return useMutation({
    mutationFn: async (uri: string) => {
      const { path, uploadUrl } = await api<UploadUrl>('/users/me/photo/upload-url', { method: 'POST' });
      await uploadToSignedUrl(uploadUrl, uri);
      // Demo mode has no storage, so it keeps the local pick to show it back.
      return api('/users/me', { method: 'PATCH', body: { photoPath: path, demoPhotoUri: env.demo ? uri : undefined } });
    },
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
