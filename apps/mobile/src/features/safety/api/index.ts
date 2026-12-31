import type { BlockedUser, BlockResult, MyReport, ReportReason } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, uploadPhoto } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

/** Perfil > Conta > Usuários bloqueados. */
export const useBlockedUsers = () => useQuery({ queryKey: keys.blockedUsers, queryFn: () => api<BlockedUser[]>('/users/me/blocks') });

/** A block changes search, favorites, chats, orders and the profile itself: everything is fetched again. */
const refreshEverything = () => queryClient.invalidateQueries();

export function useBlock() {
  return useMutation({
    mutationFn: (userId: string) => api<BlockResult>(`/users/${userId}/block`, { method: 'PUT' }),
    onSuccess: refreshEverything,
  });
}

export function useUnblock() {
  return useMutation({
    mutationFn: (userId: string) => api<{ blocked: false }>(`/users/${userId}/block`, { method: 'DELETE' }),
    onSuccess: refreshEverything,
  });
}

/** Perfil > Conta > Minhas denúncias, newest first. */
export const useMyReports = () => useQuery({ queryKey: keys.myReports, queryFn: () => api<MyReport[]>('/users/me/reports') });

const refreshReports = () => queryClient.invalidateQueries({ queryKey: keys.myReports });

async function uploadReportPhotos(photoUris: string[]): Promise<string[]> {
  const photoPaths: string[] = [];
  for (const uri of photoUris) photoPaths.push(await uploadPhoto('/users/me/report-photos/upload-url', uri));
  return photoPaths;
}

export interface NewReport {
  userId: string;
  reason: ReportReason;
  details?: string;
  /** Set when reporting one of their work photos. */
  workPhotoId?: string;
  /** Optional images, up to MAX_REPORT_PHOTOS. */
  photoUris: string[];
  /** "Também bloquear esta pessoa", checked by default. */
  block: boolean;
}

export function useReport() {
  return useMutation({
    mutationFn: async ({ userId, photoUris, ...body }: NewReport) => {
      const photoPaths = await uploadReportPhotos(photoUris);
      return api<BlockResult>(`/users/${userId}/reports`, { method: 'POST', body: { ...body, photoPaths } });
    },
    onSuccess: (result) => {
      if (result.blocked) return refreshEverything();
      void refreshReports();
    },
    // Refused because one is already open (sent from another phone): the list then shows it.
    onError: () => void refreshReports(),
  });
}

/** More text or images for a report of mine that is still open. */
export function useAddToReport() {
  return useMutation({
    mutationFn: async ({ reportId, details, photoUris }: { reportId: string; details?: string; photoUris: string[] }) => {
      const photoPaths = await uploadReportPhotos(photoUris);
      return api<{ added: true }>(`/users/me/reports/${reportId}/additions`, { method: 'POST', body: { details, photoPaths } });
    },
    // Also after an error: it may have been closed meanwhile.
    onSettled: refreshReports,
  });
}
