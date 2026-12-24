import type { ConversationSummary, Message } from '@lebre/shared';
import { type InfiniteData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

export const useConversations = () =>
  useQuery({ queryKey: keys.conversations, queryFn: () => api<ConversationSummary[]>('/conversations') });

/** The latest message is from the other person and I have not opened it. */
export function isUnread(chat: ConversationSummary, myId?: string): boolean {
  const last = chat.messages[0];
  return !!last && last.authorId !== myId && !last.readAt;
}

const MESSAGES_PAGE = 50;

/** Newest first, the order the chat list draws them in. A message that moved to the next page meanwhile counts once. */
function newestFirst({ pages }: InfiniteData<Message[]>): Message[] {
  const seen = new Set<string>();
  return pages.flatMap((page) => [...page].reverse()).filter((m) => !seen.has(m.id) && !!seen.add(m.id));
}

/** The latest messages; `fetchNextPage` brings the older ones. */
export function useMessages(id: string) {
  const messages = useInfiniteQuery({
    queryKey: keys.messages(id),
    queryFn: ({ pageParam }) => api<Message[]>(`/conversations/${id}/messages`, { query: { page: pageParam, pageSize: MESSAGES_PAGE } }),
    initialPageParam: 1,
    getNextPageParam: (last, _pages, page) => (last.length === MESSAGES_PAGE ? page + 1 : undefined),
    select: newestFirst,
    refetchInterval: 15_000,
  });
  // Reading them marks them as read on the API: the list of conversations drops its "new message" dot.
  const newest = messages.data?.[0]?.id;
  useEffect(() => {
    if (newest) void queryClient.invalidateQueries({ queryKey: keys.conversations });
  }, [newest]);
  return messages;
}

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
      queryClient.setQueryData<InfiniteData<Message[]>>(keys.messages(id), (old) => {
        // The real-time event may have brought it before this answer.
        if (!old || old.pages.some((page) => page.some((m) => m.id === message.id))) return old;
        const [latest = [], ...older] = old.pages;
        return { ...old, pages: [[...latest, message], ...older] };
      });
      void queryClient.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}
