import { router } from 'expo-router';
import { Plus, SearchX } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Button, ErrorState, Loading, SectionHeader, Sticker } from '@/components';
import { CategoryCluster } from '@/features/professionals/components/CategoryCluster';
import { ProfessionalCard } from '@/features/professionals/components/ProfessionalCard';
import { useProfessionalsByName } from '@/features/professionals/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { colors, spacing } from '@/theme';

/**
 * Professionals found by name from the home search bar, from any city. Each card says where they work (city only,
 * never an address) and what they do (the category icons packed at its end, named for screen readers). Ordering a service stays one tap away below the results.
 */
export function NameSearchResults({ text }: { text: string }) {
  const results = useProfessionalsByName(useDebouncedValue(text));
  const list = results.data ?? [];

  return (
    <View style={{ gap: spacing.lg }}>
      <SectionHeader title="Profissionais" />
      {results.isError ? (
        <ErrorState error={results.error} onRetry={() => results.refetch()} />
      ) : results.isPending ? (
        <Loading />
      ) : list.length ? (
        list.map((p) => (
          <ProfessionalCard
            key={p.id}
            pro={p}
            city={p.city}
            right={<CategoryCluster categories={p.categories} />}
          />
        ))
      ) : (
        <Sticker shadow={false} contentStyle={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <SearchX size={22} color={colors.muted} strokeWidth={2.5} />
          <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
            Nenhum profissional com esse nome.
          </AppText>
        </Sticker>
      )}
      <Button label="Fazer um pedido" icon={Plus} variant="outline" onPress={() => router.push('/orders/new')} />
    </View>
  );
}
