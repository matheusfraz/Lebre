import type {
  Category,
  City,
  FavoriteProfessional,
  ProfessionalNameResult,
  ProfessionalStatus,
  ProfessionalProfile,
  ProfessionalSearchResult,
  WorkPhoto,
} from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, api, uploadPhoto, uploadToSignedUrl } from '@/lib/api';
import { env } from '@/lib/env';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { keys, queryClient } from '@/lib/query';

/** Professionals of a category in the city of the address picked on the home screen (its `cityId`). */
export interface SearchParams {
  categoryId?: string;
  cityId?: number;
}

export const useProfessionals = (params: SearchParams) =>
  useQuery({
    queryKey: keys.professionals(params),
    queryFn: () => api<ProfessionalSearchResult[]>('/professionals', { query: { ...params } }),
    enabled: !!params.categoryId && !!params.cityId,
  });

/** Letters typed before the city search runs. */
export const CITY_SEARCH_MIN_CHARS = 2;

/** Search bar of "Em qual cidade você atende?": any city of Brazil, by the start of its name ("Bom Jesus, RS" narrows the state). */
export const useCitySearch = (text: string) => {
  const q = text.trim().replace(/\s+/g, ' ');
  return useQuery({
    queryKey: keys.cities(q.toLowerCase()),
    queryFn: () => api<City[]>('/cities', { query: { q } }),
    enabled: q.length >= CITY_SEARCH_MIN_CHARS,
    placeholderData: (previous) => previous,
    staleTime: Infinity,
  });
};

/** Letters typed before the name search runs (BusinessRules.NAME_SEARCH.MIN_CHARS in the API). */
export const NAME_SEARCH_MIN_CHARS = 2;

/** Search bar of the home screen: professionals by name, from any city. Runs from 2 letters on. */
export const useProfessionalsByName = (text: string) => {
  const q = text.trim().replace(/\s+/g, ' ');
  return useQuery({
    queryKey: keys.professionalsByName(q.toLowerCase()),
    queryFn: () => api<ProfessionalNameResult[]>('/professionals/search', { query: { q } }),
    enabled: q.length >= NAME_SEARCH_MIN_CHARS,
    // Keeps the previous results on screen while the next letters load, instead of flashing a spinner.
    placeholderData: (previous) => previous,
  });
};

export const useProfessional = (id: string | undefined) =>
  useQuery({ queryKey: keys.professional(id ?? ''), queryFn: () => api<ProfessionalProfile>(`/professionals/${id}`), enabled: !!id });

/** My own professional profile, shown in the Perfil tab and changed in its edit screen. */
export interface MyProfessional {
  description: string | null;
  /** The one city served, any city of Brazil (City.id), with its name and state. Not the city of the address. */
  cityId: number;
  city: string;
  state: string;
  status: ProfessionalStatus;
  verifiedAt: string | null;
  createdAt: string;
  categories: { category: Category }[];
  metrics: { averageRating: number | null; ratingCount: number } | null;
  workPhotos: WorkPhoto[];
  completedBookings: number;
  /** Services kept, out of 100. Null below 5 services. */
  keptPercent: number | null;
}

export type ProfessionalChanges = Partial<Pick<MyProfessional, 'description' | 'cityId'>>;

export function useUpdateProfessional() {
  return useMutation({
    mutationFn: (body: ProfessionalChanges) => api('/professionals/me', { method: 'PATCH', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['professional'] });
      // Another city changes which orders reach me.
      void queryClient.invalidateQueries({ queryKey: keys.availableOrders });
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
      void queryClient.invalidateQueries({ queryKey: ['professional'] });
      void queryClient.invalidateQueries({ queryKey: keys.availableOrders });
    },
  });
}

const WORK_PHOTOS = '/professionals/me/work-photos';
/** Longest side of the full photo and of the small copy the profile shows, in pixels. */
const WORK_PHOTO_SIDE = 1280;
const WORK_PHOTO_THUMB_SIDE = 480;

const refreshProfiles = () => queryClient.invalidateQueries({ queryKey: ['professional'] });

export interface NewWorkPhoto {
  uri: string;
  width: number;
  height: number;
  caption: string;
}

/** "Fotos de trabalhos": sends the photo and a small copy of it, then puts both on my profile. */
export function useAddWorkPhoto() {
  return useMutation({
    mutationFn: async ({ uri, width, height, caption }: NewWorkPhoto) => {
      // One after the other: two full-size photos in memory at once can be too much for Android.
      const size = { width, height };
      const photoPath = await uploadPhoto(`${WORK_PHOTOS}/upload-url`, uri, size, WORK_PHOTO_SIDE);
      const thumbPath = await uploadPhoto(`${WORK_PHOTOS}/upload-url`, uri, size, WORK_PHOTO_THUMB_SIDE);
      return api<WorkPhoto>(WORK_PHOTOS, {
        method: 'POST',
        body: { photoPath, thumbPath, caption: caption || undefined, demoPhotoUri: env.demo ? uri : undefined },
      });
    },
    onSettled: refreshProfiles,
  });
}

export function useSetWorkPhotoCaption() {
  return useMutation({
    mutationFn: ({ id, caption }: { id: string; caption: string }) =>
      api<WorkPhoto>(`${WORK_PHOTOS}/${id}`, { method: 'PATCH', body: { caption } }),
    onSettled: refreshProfiles,
  });
}

export function useDeleteWorkPhoto() {
  return useMutation({ mutationFn: (id: string) => api(`${WORK_PHOTOS}/${id}`, { method: 'DELETE' }), onSettled: refreshProfiles });
}

export const useFavorites = () =>
  useQuery({ queryKey: keys.favorites, queryFn: () => api<FavoriteProfessional[]>('/professionals/favorites') });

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
  /** The city served (City.id). */
  cityId: number;
  categoryIds: string[];
}

export function useBecomeProfessional() {
  return useMutation({
    mutationFn: (body: BecomeProfessional) => api('/professionals', { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.me });
      void queryClient.invalidateQueries({ queryKey: keys.subscription });
    },
  });
}

/** What the person reads when the CPF check or the verification fails, by the API's `code`. */
const VERIFICATION_ERRORS: Record<string, string> = {
  invalid_cpf: 'Confira o CPF: os números não batem.',
  cpf_in_use: 'Este CPF já está ligado a outra conta de profissional do Lebre. Se ela é sua, fale com o suporte.',
  cpf_mismatch: 'Este CPF é diferente do que você cadastrou na assinatura.',
  invalid_birth_date: 'Confira a data de nascimento.',
  underage: 'Para trabalhar no Lebre é preciso ter 18 anos ou mais.',
  verification_pending: 'Seus documentos já estão em análise.',
  already_verified: 'Sua identidade já foi verificada.',
};

/** Message in Portuguese for an error of the verification screen. */
export function verificationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code && VERIFICATION_ERRORS[error.code]) return VERIFICATION_ERRORS[error.code];
    if (error.status === 429) return 'Muitas tentativas. Tente de novo daqui a uma hora.';
    if (error.status === 400) return 'Confira os dados e as fotos.';
  }
  return (error as Error)?.message || 'Não foi possível enviar. Tente de novo em instantes.';
}

/** Checks a typed CPF (check digits, not used by another professional) before the photos are sent. */
export function useCheckCpf() {
  return useMutation({
    mutationFn: (cpf: string) => api<{ valid: true }>('/professionals/me/cpf/check', { method: 'POST', body: { cpf } }),
    retry: false,
  });
}

/** A picked photo: its file and size (the size lets it be shrunk in one pass). */
export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}

export interface VerificationInput {
  cpf: string;
  /** YYYY-MM-DD. */
  birthDate: string;
  documentFront: PickedPhoto;
  documentBack: PickedPhoto;
  selfie: PickedPhoto;
}

/**
 * Sends the identity verification: asks for the three upload links (one private folder), uploads a smaller
 * copy of each photo, then the CPF, birth date and the paths. The profile is then "em análise".
 */
export function useSubmitVerification() {
  return useMutation({
    mutationFn: async ({ cpf, birthDate, documentFront, documentBack, selfie }: VerificationInput) => {
      const urls = await api<Record<'documentFront' | 'documentBack' | 'selfie', { path: string; uploadUrl: string }>>(
        '/professionals/me/verification/upload-urls',
        { method: 'POST' },
      );
      try {
        // One photo at a time (shrink, then send): three camera photos handled at once can use enough memory
        // for Android to close the app.
        for (const [photo, url] of [
          [documentFront, urls.documentFront],
          [documentBack, urls.documentBack],
          [selfie, urls.selfie],
        ] as const) {
          await uploadToSignedUrl(url.uploadUrl, env.demo ? photo.uri : await shrinkPhoto(photo.uri, photo));
        }
      } catch (e) {
        throw new Error('Não conseguimos enviar as fotos. Confira a internet e tente de novo.', { cause: e });
      }
      return api('/professionals/me/verification', {
        method: 'POST',
        body: {
          cpf,
          birthDate,
          documentFrontPath: urls.documentFront.path,
          documentBackPath: urls.documentBack.path,
          selfiePath: urls.selfie.path,
        },
      });
    },
    retry: false,
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.me }),
  });
}
