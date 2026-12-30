import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, EmptyState, ErrorState, Header, Loading, Screen, Sticker } from '@/components';
import { personName } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useMyReports } from '../api';
import { ReportStatusBadge } from '../components/ReportStatusBadge';
import { REPORT_REASONS } from '../reasons';

/** Perfil > Conta > Minhas denúncias: everyone I reported. One "Em análise" can still get more text and images. */
export function MyReportsScreen() {
  const reports = useMyReports();

  return (
    <Screen onRefresh={() => reports.refetch()} refreshing={reports.isRefetching}>
      <Header title="Minhas denúncias" />
      {reports.isLoading ? (
        <Loading />
      ) : reports.error ? (
        <ErrorState error={reports.error} onRetry={() => reports.refetch()} />
      ) : !reports.data?.length ? (
        <EmptyState title="Nenhuma denúncia" message="Para denunciar alguém, toque em ⋯ no perfil da pessoa." />
      ) : (
        <>
          <AppText color={colors.muted}>
            Enquanto estiver em análise, você pode completar com mais texto ou imagens. A pessoa não fica sabendo quem denunciou.
          </AppText>
          {reports.data.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => router.push({ pathname: '/profile/reports/[id]', params: { id: r.id } })}
              accessibilityRole="button"
            >
              <Sticker contentStyle={{ padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Avatar name={r.target.name} photoUrl={r.target.photoUrl} size={48} />
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="h3" numberOfLines={1}>
                    {personName(r.target, 'Usuário do Lebre')}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    {REPORT_REASONS[r.reason]} · {new Date(r.createdAt).toLocaleDateString('pt-BR')}
                  </AppText>
                  <ReportStatusBadge status={r.status} />
                </View>
                <ChevronRight size={20} color={colors.subtle} strokeWidth={2.5} />
              </Sticker>
            </Pressable>
          ))}
        </>
      )}
    </Screen>
  );
}
