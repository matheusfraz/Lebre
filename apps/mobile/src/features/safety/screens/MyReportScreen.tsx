import { useLocalSearchParams } from 'expo-router';
import { EmptyState, ErrorState, Header, Loading, Screen } from '@/components';
import { personFirstName } from '@/lib/format';
import { useMyReports } from '../api';
import { ReportDetails } from '../components/ReportDetails';

/** One of Minhas denúncias: what I sent, and more to add while it is "Em análise". */
export function MyReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const reports = useMyReports();
  const report = reports.data?.find((r) => r.id === id);

  return (
    <Screen onRefresh={() => reports.refetch()} refreshing={reports.isRefetching}>
      <Header title={report ? `Denúncia contra ${personFirstName(report.target, 'esta pessoa')}` : 'Denúncia'} />
      {reports.isLoading ? (
        <Loading />
      ) : report ? (
        <ReportDetails report={report} />
      ) : reports.error ? (
        <ErrorState error={reports.error} onRetry={() => reports.refetch()} />
      ) : (
        <EmptyState title="Denúncia não encontrada" message="Volte e abra de novo pela lista." />
      )}
    </Screen>
  );
}
