import { MAX_CATEGORIES_PER_PROFESSIONAL as MAX } from '@lebre/shared';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, EmptyState, ErrorState, Header, Loading, Screen } from '@/components';
import { useSession } from '@/features/auth/session';
import { useCategories } from '@/features/orders/api';
import { CategoryTile, TileGrid } from '@/features/orders/components/CategoryTile';
import { colors } from '@/theme';
import { useMyProfessional, useSetCategories } from '../api';

/** Only for professionals: the kinds of service they do. Their profile shows one icon per category. */
export function ProCategoriesScreen() {
  const { me } = useSession();
  if (!me?.professional) {
    return (
      <Screen>
        <Header title="Categorias" />
        <EmptyState title="Só para profissionais" message="Cadastre-se como profissional para escolher os serviços que você faz." />
      </Screen>
    );
  }
  return <Picker />;
}

function Picker() {
  const categories = useCategories();
  const mine = useMyProfessional();
  const save = useSetCategories();
  // Null until the professional touches a tile: until then the saved categories show.
  const [picked, setPicked] = useState<string[] | null>(null);
  const [error, setError] = useState<string>();
  // A saved category no longer offered has no tile to untick and the API refuses it, so it is left out.
  const offered = new Set(categories.data?.map((c) => c.id));
  const selected = picked ?? mine.data?.categories.map((c) => c.category.id).filter((id) => offered.has(id)) ?? [];

  const tooMany = selected.length > MAX;

  function toggle(id: string) {
    if (selected.includes(id)) return setPicked(selected.filter((x) => x !== id));
    // At the limit a new tap does nothing: the counter above says why.
    if (selected.length >= MAX) return;
    setPicked([...selected, id]);
  }

  async function submit() {
    setError(undefined);
    try {
      await save.mutateAsync(selected);
      router.back();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const loading = categories.isLoading || mine.isLoading;
  const failed = categories.error ?? mine.error;

  return (
    <Screen
      footer={
        <View style={{ gap: 8 }}>
          {error && (
            <AppText variant="small" color={colors.danger} center>
              {error}
            </AppText>
          )}
          <Button
            label="Salvar categorias"
            icon={Check}
            onPress={submit}
            loading={save.isPending}
            disabled={!selected.length || tooMany || loading}
          />
        </View>
      }
    >
      <Header title="O que você faz?" />
      <AppText color={colors.muted}>
        Escolha até {MAX} categorias, as que você mais domina. Você recebe pedidos delas e o ícone de cada uma aparece no seu perfil.
      </AppText>
      <AppText variant="h3" color={tooMany ? colors.danger : colors.ink}>
        {tooMany ? `Desmarque ${selected.length - MAX} para salvar (máximo ${MAX})` : `${selected.length} de ${MAX} escolhidas`}
      </AppText>
      {loading ? (
        <Loading />
      ) : failed ? (
        <ErrorState error={failed} onRetry={() => Promise.all([categories.refetch(), mine.refetch()])} />
      ) : (
        <TileGrid>
          {categories.data?.map((c) => (
            <CategoryTile key={c.id} category={c} selected={selected.includes(c.id)} onPress={() => toggle(c.id)} />
          ))}
        </TileGrid>
      )}
    </Screen>
  );
}
