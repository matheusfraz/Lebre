import type { ProfessionalProfile, ProfessionalSearchResult } from '@lebre/shared';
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
