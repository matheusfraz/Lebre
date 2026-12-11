import type { LegalDocument, LegalDocumentContent } from '@lebre/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { keys, queryClient } from '@/lib/query';

const legalQuery = (document: LegalDocument) => ({
  queryKey: keys.legal(document),
  queryFn: () => api<LegalDocumentContent>(`/legal/${document}`),
  staleTime: 5 * 60_000,
});

/** The current text of the Termos de Uso or the Política de Privacidade, served by the API. */
export const useLegalDocument = (document: LegalDocument) => useQuery(legalQuery(document));

/**
 * Accepts the current version of each document still pending (`me.pendingConsents`). The API saves the
 * version, the date and the IP. The version comes from the API at that moment, so it is always the current one.
 */
export function useAcceptLegal() {
  return useMutation({
    mutationFn: async (documents: LegalDocument[]) => {
      for (const document of documents) {
        const { version } = await queryClient.fetchQuery({ ...legalQuery(document), staleTime: 0 });
        await api('/users/me/consents', { method: 'POST', body: { document, version } });
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.me }),
  });
}
