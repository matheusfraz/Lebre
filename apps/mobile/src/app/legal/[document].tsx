import { Redirect, useLocalSearchParams } from 'expo-router';
import { LegalDocumentScreen } from '@/features/legal/screens/LegalDocumentScreen';

/** `/legal/terms` and `/legal/privacy`. */
export default function LegalDocumentRoute() {
  const { document } = useLocalSearchParams<{ document: string }>();
  if (document !== 'terms' && document !== 'privacy') return <Redirect href="/" />;
  return <LegalDocumentScreen document={document} />;
}
