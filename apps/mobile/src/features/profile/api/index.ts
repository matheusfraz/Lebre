import type { Address, CepAddress, Me, MyReviews, Plan, PublicUserProfile, Subscription } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, api, uploadPhoto } from '@/lib/api';
import { env } from '@/lib/env';
import { DEMO_CODE } from '@/lib/demo';
import { keys, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';

export const useAddresses = () => useQuery({ queryKey: keys.addresses, queryFn: () => api<Address[]>('/users/me/addresses') });

/** The main address (the API lists it first): its city is the one on the profile. */
export const defaultAddressOf = (list: Address[] | undefined): Address | undefined => list?.find((a) => a.isDefault) ?? list?.[0];

/** Street, neighborhood and city come from the CEP; street and neighborhood are sent only when the CEP has none. */
export interface NewAddress {
  zipCode: string;
  number: string;
  complement?: string;
  street?: string;
  neighborhood?: string;
  label?: string;
  /** Optional: without it the API uses the center of the CEP's city. */
  latitude?: number;
  longitude?: number;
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

/**
 * The CEP of a street (state as 2 letters), for "Usar minha localização" when the phone gives only the
 * city's general CEP. With the number, picks the right CEP of a long street. Null when none is found.
 */
export async function findCepByStreet(place: { state: string; city: string; street: string; number?: string }): Promise<CepAddress | null> {
  const number = place.number?.match(/^\d+/)?.[0];
  try {
    return await api<CepAddress>('/users/me/addresses/cep', {
      query: { state: place.state, city: place.city, street: place.street, number },
    });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

export function useCreateAddress() {
  return useMutation({
    mutationFn: (body: NewAddress) => api<Address>('/users/me/addresses', { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.addresses });
      // The first address completes the sign-up (`me.onboarded`).
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
  });
}

/** Perfil > Endereços: makes this the main address, whose city shows on the profile. */
export function useSetDefaultAddress() {
  return useMutation({
    mutationFn: (id: string) => api<Address>(`/users/me/addresses/${id}/default`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.addresses }),
  });
}

export function useDeleteAddress() {
  return useMutation({
    mutationFn: (id: string) => api(`/users/me/addresses/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.addresses }),
  });
}

/** Reviews other people left about me, as a client or as a professional. */
/** Someone else's public profile, opened by tapping the author of a review. */
export const usePublicProfile = (id: string | undefined) =>
  useQuery({ queryKey: keys.publicProfile(id ?? ''), queryFn: () => api<PublicUserProfile>(`/users/${id}/profile`), enabled: !!id });

export const useMyReviews = () => useQuery({ queryKey: keys.myReviews, queryFn: () => api<MyReviews>('/users/me/reviews') });

export function useUpdateMe() {
  return useMutation({
    mutationFn: (body: { name?: string; phone?: string }) => api('/users/me', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
  });
}

/**
 * Only professionals confirm their phone, by SMS: Supabase Auth adds the number to the e-mail account
 * ("phone change") and sends the code. `phone` is +55… In demo mode no SMS goes out.
 */
export async function sendPhoneCode(phone: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.updateUser({ phone });
  if (error) throw new Error('Não conseguimos mandar o SMS. Confira o número ou tente em alguns minutos.');
}

/** Checks the SMS code with Supabase Auth, then the API saves the number in the new token as confirmed. */
export function useConfirmPhone() {
  return useMutation({
    mutationFn: async ({ phone, code }: { phone: string; code: string }) => {
      if (supabase) {
        const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: 'phone_change' });
        if (error) throw new Error('Código inválido ou expirado.');
      } else if (code !== DEMO_CODE) {
        throw new Error('Código inválido.');
      }
      return api<Me>('/users/me/phone/confirm', { method: 'POST' });
    },
    onSuccess: (me) => queryClient.setQueryData(keys.me, me),
  });
}

/** Uploads a picked photo and makes it the profile photo. The API removes the previous one. */
export function useUpdatePhoto() {
  return useMutation({
    mutationFn: async ({ uri, width, height }: { uri: string; width: number; height: number }) => {
      // The picker gives the size, so the photo is shrunk in one pass (less memory).
      const path = await uploadPhoto('/users/me/photo/upload-url', uri, { width, height });
      // Demo mode has no storage, so it keeps the local pick to show it back.
      return api('/users/me', { method: 'PATCH', body: { photoPath: path, demoPhotoUri: env.demo ? uri : undefined } });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
  });
}

/**
 * Deletes the account for good (Perfil > Conta > Excluir conta). The API answers 409 while a service
 * is booked. Afterwards the session ends here too.
 */
export function useDeleteAccount() {
  return useMutation({ mutationFn: () => api('/users/me', { method: 'DELETE' }) });
}

export const useSubscription = (enabled: boolean) =>
  useQuery({ queryKey: keys.subscription, queryFn: () => api<Subscription>('/subscriptions/me'), enabled });

export function useChangePlan() {
  return useMutation({
    mutationFn: (plan: Plan) => api<Subscription>('/subscriptions/me/plan', { method: 'PATCH', body: { plan } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.subscription });
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
  });
}
