import type { AppNotification } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

/** The last 30 days, newest first. Chat messages are not here: "Conversas" counts them. */
export const useNotifications = () => useQuery({ queryKey: keys.notifications, queryFn: () => api<AppNotification[]>('/notifications') });

/** Everything up to `until` was on screen: it is not new any more, and the bell drops its number at once. */
export function useMarkNotificationsSeen() {
  return useMutation({
    mutationFn: (until: string) => api('/notifications/seen', { method: 'POST', body: { until } }),
    onMutate: async (until) => {
      await queryClient.cancelQueries({ queryKey: keys.notifications });
      queryClient.setQueryData<AppNotification[]>(keys.notifications, (list) =>
        list?.map((n) => (n.unread && n.createdAt <= until ? { ...n, unread: false } : n)),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.notifications }),
  });
}
