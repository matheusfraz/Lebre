import type { AccountNotice, AccountSuspension, Me } from '@lebre/shared';
import { useMutation } from '@tanstack/react-query';
import { useSession } from '@/features/auth/session';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

/** My suspension, while it lasts. */
export function useSuspension(): AccountSuspension | null {
  const suspension = useSession().me?.suspension;
  return suspension && new Date(suspension.endsAt) > new Date() ? suspension : null;
}

/** "06/01": the last day of a suspension, which ends at the midnight after it. */
export const lastDay = (endsAt: string) =>
  new Date(new Date(endsAt).getTime() - 1).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** "Entendi": it leaves the screen at once. If the API does not hear of it, it shows again the next time the app opens. */
export const useCloseNotice = () =>
  useMutation({
    mutationFn: (notice: AccountNotice) => api(`/users/me/notices/${notice.id}/seen`, { method: 'POST' }),
    onMutate: ({ id }) => queryClient.setQueryData<Me>(keys.me, (me) => me && { ...me, notices: me.notices?.filter((n) => n.id !== id) }),
  });
