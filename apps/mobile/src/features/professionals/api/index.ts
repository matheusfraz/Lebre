import type { Category, FavoriteProfessional, ProfessionalStatus, ProfessionalProfile, ProfessionalSearchResult } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export interface SearchParams {
  categoryId?: string;
  latitude?: number;
  longitude?: number;
}

export const useProfessionals = (params: SearchParams) =>
  useQuery({
    queryKey: keys.professionals(params),
    queryFn: () => api<ProfessionalSearchResult[]>('/professionals', { query: { ...params } }),
    enabled: !!params.categoryId && params.latitude !== undefined,
  });

export const useProfessional = (id: string | undefined) =>
  useQuery({ queryKey: keys.professional(id ?? ''), queryFn: () => api<ProfessionalProfile>(`/professionals/${id}`), enabled: !!id });

/** My own professional profile, shown in the Perfil tab and changed in its edit screen. */
export interface MyProfessional {
  description: string | null;
  city: string;
  radiusKm: number;
  baseLatitude: number;
  baseLongitude: number;
  status: ProfessionalStatus;
  verifiedAt: string | null;
  createdAt: string;
  categories: { category: Category }[];
  metrics: { adjustedRating: number; ratingCount: number } | null;
  completedBookings: number;
}

export type ProfessionalChanges = Partial<Pick<MyProfessional, 'description' | 'city' | 'radiusKm' | 'baseLatitude' | 'baseLongitude'>>;

export function useUpdateProfessional() {
  return useMutation({
    mutationFn: (body: ProfessionalChanges) => api('/professionals/me', { method: 'PATCH', body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['professional'] });
      // A new base or radius changes which orders reach me.
      queryClient.invalidateQueries({ queryKey: keys.availableOrders });
    },
  });
}

export const useMyProfessional = (enabled = true) =>
  useQuery({ queryKey: keys.myProfessional, queryFn: () => api<MyProfessional>('/professionals/me'), enabled });

export function useSetCategories() {
  return useMutation({
    mutationFn: (categoryIds: string[]) => api<MyProfessional>('/professionals/me/categories', { method: 'PUT', body: { categoryIds } }),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.myProfessional, data);
      // My public profile and the orders I can quote follow the categories.
      queryClient.invalidateQueries({ queryKey: ['professional'] });
      queryClient.invalidateQueries({ queryKey: keys.availableOrders });
    },
  });
}

export const useFavorites = () => useQuery({ queryKey: keys.favorites, queryFn: () => api<FavoriteProfessional[]>('/professionals/favorites') });

/** Heart on the profile. Updates the list right away and rolls back if the request fails. */
export function useToggleFavorite() {
  return useMutation({
    mutationFn: ({ pro, favorite }: { pro: FavoriteProfessional; favorite: boolean }) =>
      api(`/professionals/${pro.id}/favorite`, { method: favorite ? 'PUT' : 'DELETE' }),
    onMutate: async ({ pro, favorite }) => {
      await queryClient.cancelQueries({ queryKey: keys.favorites });
      const previous = queryClient.getQueryData<FavoriteProfessional[]>(keys.favorites);
      queryClient.setQueryData<FavoriteProfessional[]>(keys.favorites, (list = []) =>
        favorite ? [pro, ...list.filter((p) => p.id !== pro.id)] : list.filter((p) => p.id !== pro.id),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => queryClient.setQueryData(keys.favorites, ctx?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.favorites }),
  });
}

export interface BecomeProfessional {
  description?: string;
  baseLatitude: number;
  baseLongitude: number;
  city: string;
  radiusKm: number;
  categoryIds: string[];
}

export function useBecomeProfessional() {
  return useMutation({
    mutationFn: (body: BecomeProfessional) => api('/professionals', { method: 'POST', body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.me });
      queryClient.invalidateQueries({ queryKey: keys.subscription });
    },
  });
}
