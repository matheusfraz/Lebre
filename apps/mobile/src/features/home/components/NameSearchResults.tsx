import { router } from 'expo-router';
import { Plus, SearchX } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Button, ErrorState, Loading, SectionHeader, Sticker } from '@/components';
import { ProfessionalCard } from '@/features/professionals/components/ProfessionalCard';
import { useProfessionalsByName } from '@/features/professionals/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { colors, spacing } from '@/theme';

/**
 * Professionals found by name from the home search bar, from any city. Each card says what they do and
 * where (city only, never an address). Ordering a service stays one tap away below the results.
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
          <ProfessionalCard key={p.id} pro={p} category={[p.categories.map((c) => c.name).join(', '), p.city].filter(Boolean).join(' · ')} />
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
