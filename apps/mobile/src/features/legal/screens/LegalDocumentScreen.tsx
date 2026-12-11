import type { LegalDocument } from '@lebre/shared';
import { AppText, ErrorState, Header, Loading, Screen } from '@/components';
import { colors } from '@/theme';
import { useLegalDocument } from '../api';
import { LegalText } from '../components/LegalText';

/** "2026-12-11" as 11/12/2026; any other version as it is. */
const versionLabel = (version: string) => version.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');

/** The full Termos de Uso or Política de Privacidade, opened from the links of the acceptance box. Works signed in or out. */
export function LegalDocumentScreen({ document }: { document: LegalDocument }) {
  const query = useLegalDocument(document);
  const title = query.data?.title ?? (document === 'terms' ? 'Termos de Uso' : 'Política de Privacidade');

  return (
    <Screen>
      <Header title={title} />
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <AppText variant="small" color={colors.muted}>
            Versão de {versionLabel(query.data.version)}
          </AppText>
          <LegalText text={query.data.text} />
        </>
      )}
    </Screen>
  );
}
