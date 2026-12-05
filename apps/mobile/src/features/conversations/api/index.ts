import type { ConversationSummary, Message } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useConversations = () => useQuery({ queryKey: keys.conversations, queryFn: () => api<ConversationSummary[]>('/conversations') });

export const useMessages = (id: string) =>
  useQuery({ queryKey: keys.messages(id), queryFn: () => api<Message[]>(`/conversations/${id}/messages`), refetchInterval: 15_000 });

export function useSendMessage(id: string) {
  return useMutation({
    mutationFn: (text: string) => api<Message>(`/conversations/${id}/messages`, { method: 'POST', body: { text } }),
    onSuccess: (message) => {
      queryClient.setQueryData<Message[]>(keys.messages(id), (old) => [...(old ?? []), message]);
      queryClient.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}
