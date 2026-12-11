import type { BlockedUser, BlockResult, ReportReason } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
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

export interface NewReport {
  userId: string;
  reason: ReportReason;
  details?: string;
  /** "Também bloquear esta pessoa", checked by default. */
  block: boolean;
}

export function useReport() {
  return useMutation({
    mutationFn: ({ userId, ...body }: NewReport) => api<BlockResult>(`/users/${userId}/reports`, { method: 'POST', body }),
    onSuccess: (result) => {
      if (result.blocked) return refreshEverything();
    },
  });
}
