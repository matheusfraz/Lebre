import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

/** `nextAt`: when I can send another feedback (one every 24 hours), null when I can now. */
export const useMyFeedback = () =>
  useQuery({ queryKey: keys.myFeedback, queryFn: () => api<{ nextAt: string | null }>('/feedback/me'), staleTime: 0 });

export function useSendFeedback() {
  return useMutation({
    mutationFn: (body: { stars: number; comment?: string }) => api<{ sent: true }>('/feedback', { method: 'POST', body }),
    // Also after an error: it may have been sent from another phone.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: keys.myFeedback }),
  });
}
