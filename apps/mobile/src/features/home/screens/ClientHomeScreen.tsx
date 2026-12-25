import { Heart } from 'lucide-react-native';
import { useState } from 'react';
import { Hint, Loading, SectionHeader, TabPage } from '@/components';
import { useCategories } from '@/features/orders/api';
import { ProfessionalStrip } from '@/features/professionals/components/ProfessionalStrip';
import { NAME_SEARCH_MIN_CHARS, useFavorites } from '@/features/professionals/api';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { keys, queryClient } from '@/lib/query';
import { colors } from '@/theme';
import { CategorySection } from '../components/CategorySection';
import { HomeTopBar } from '../components/HomeTopBar';
import { HowItWorksCarousel } from '../components/HowItWorksCarousel';
import { NameSearchBar } from '../components/NameSearchBar';
import { NameSearchResults } from '../components/NameSearchResults';
import { NearbySection } from '../components/NearbySection';
import { NewOrderCard } from '../components/NewOrderCard';

export function ClientHomeScreen() {
  const categories = useCategories();
  const { address } = useSelectedAddress();
  const favorites = useFavorites();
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
      onRefresh={() => Promise.all([categories.refetch(), queryClient.invalidateQueries({ queryKey: keys.professionals({}) })])}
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

          {!!categories.data?.length && address && <NearbySection categories={categories.data} cityId={address.cityId} />}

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
