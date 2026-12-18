import type { ConversationSummary, Message } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useConversations = () =>
  useQuery({ queryKey: keys.conversations, queryFn: () => api<ConversationSummary[]>('/conversations') });

export const useMessages = (id: string) =>
  useQuery({ queryKey: keys.messages(id), queryFn: () => api<Message[]>(`/conversations/${id}/messages`), refetchInterval: 15_000 });

/** Client opens the chat with a professional (no order needed). Returns the existing one if there is. */
export function useStartConversation() {
  return useMutation({
    mutationFn: (professionalId: string) => api<{ id: string }>('/conversations', { method: 'POST', body: { professionalId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.conversations }),
  });
}

export function useSendMessage(id: string) {
  return useMutation({
    mutationFn: (text: string) => api<Message>(`/conversations/${id}/messages`, { method: 'POST', body: { text } }),
    onSuccess: (message) => {
      queryClient.setQueryData<Message[]>(keys.messages(id), (old) => [...(old ?? []), message]);
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}
