import { router } from 'expo-router';
import { Heart, MapPin, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { AppText, Loading, SectionHeader, Sticker, TabPage } from '@/components';
import { useCategories } from '@/features/orders/api';
import { ProfessionalStrip } from '@/features/professionals/components/ProfessionalStrip';
import { NAME_SEARCH_MIN_CHARS, useFavorites, useProfessionals } from '@/features/professionals/api';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { colors, spacing } from '@/theme';
import { CategorySection } from '../components/CategorySection';
import { HomeTopBar } from '../components/HomeTopBar';
import { HowItWorksCarousel } from '../components/HowItWorksCarousel';
import { NameSearchBar } from '../components/NameSearchBar';
import { NameSearchResults } from '../components/NameSearchResults';
import { NewOrderCard } from '../components/NewOrderCard';

/** Professionals shown sideways under "Perto de você"; "Ver todos" has the whole list. */
const NEARBY_SHOWN = 6;

export function ClientHomeScreen() {
  const categories = useCategories();
  const { address } = useSelectedAddress();
  const featured = categories.data?.[0];
  const favorites = useFavorites();
  const nearby = useProfessionals({ categoryId: featured?.id, cityId: address?.cityId });
  // Typing in the search bar swaps the home content for professionals found by name. The top shrinks to the address
  // line meanwhile, so the results fit above the keyboard.
  const [search, setSearch] = useState('');
  const searching = search.trim().length >= NAME_SEARCH_MIN_CHARS;

  return (
    <TabPage
      page="home"
      top={<HomeTopBar />}
      title={searching ? undefined : 'Do que você\nprecisa hoje?'}
      hare={!searching}
      overlap={searching ? 28 : 46}
      onRefresh={() => Promise.all([categories.refetch(), nearby.refetch()])}
      refreshing={categories.isRefetching}
    >
      {!searching && <NewOrderCard />}
      <NameSearchBar value={search} onChange={setSearch} searching={searching} />

      {searching ? (
        <NameSearchResults text={search} />
      ) : (
        <>
          <HowItWorksCarousel />
          <CategorySection categories={categories.isLoading ? undefined : (categories.data ?? [])} />

          {featured && address && (
            <>
              <SectionHeader
                title="Perto de você"
                action="Ver todos"
                onAction={() => router.push({ pathname: '/professionals', params: { categoryId: featured.id, name: featured.name } })}
              />
              {nearby.isLoading ? (
                <Loading />
              ) : nearby.data?.length ? (
                <ProfessionalStrip pros={nearby.data.slice(0, NEARBY_SHOWN)} category={featured} />
              ) : (
                <Hint icon={MapPin} color={colors.purple} text={`Ainda não há profissionais de ${featured.name} na sua cidade.`} />
              )}
            </>
          )}

          <SectionHeader title="Seus favoritos" />
          {favorites.isLoading ? (
            <Loading />
          ) : favorites.data?.length ? (
            <ProfessionalStrip pros={favorites.data} />
          ) : (
            <Hint icon={Heart} color={colors.danger} text="Toque no coração no perfil de um profissional para salvar ele aqui." />
          )}
        </>
      )}
    </TabPage>
  );
}

/** In place of a list that is still empty. */
function Hint({ icon: Icon, color, text }: { icon: LucideIcon; color: string; text: string }) {
  return (
    <Sticker shadow={false} contentStyle={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Icon size={22} color={color} strokeWidth={2.5} />
      <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
        {text}
      </AppText>
    </Sticker>
  );
}
