import { useState } from 'react';
import { TabPage } from '@/components';
import { useSuspension } from '@/features/account/api';
import { SuspensionCard } from '@/features/account/components/SuspensionCard';
import { useCategories } from '@/features/orders/api';
import { NAME_SEARCH_MIN_CHARS } from '@/features/professionals/api';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { keys, queryClient } from '@/lib/query';
import { CategorySection } from '../components/CategorySection';
import { FavoritesSection } from '../components/FavoritesSection';
import { HomeTopBar } from '../components/HomeTopBar';
import { HowItWorksCarousel } from '../components/HowItWorksCarousel';
import { NameSearchBar } from '../components/NameSearchBar';
import { NameSearchResults } from '../components/NameSearchResults';
import { NearbySection } from '../components/NearbySection';
import { NewOrderCard } from '../components/NewOrderCard';

export function ClientHomeScreen() {
  const categories = useCategories();
  const suspension = useSuspension();
  const { address } = useSelectedAddress();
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
      onRefresh={() =>
        Promise.all([
          categories.refetch(),
          queryClient.invalidateQueries({ queryKey: keys.professionals({}) }),
          queryClient.invalidateQueries({ queryKey: keys.favorites }),
        ])
      }
      refreshing={categories.isRefetching}
    >
      {!searching &&
        (suspension ? (
          <SuspensionCard suspension={suspension} text="Até lá você não faz pedidos novos. Os serviços já marcados continuam." />
        ) : (
          <NewOrderCard />
        ))}
      <NameSearchBar value={search} onChange={setSearch} searching={searching} />

      {searching ? (
        <NameSearchResults text={search} />
      ) : (
        <>
          <HowItWorksCarousel />
          <CategorySection categories={categories.isLoading ? undefined : (categories.data ?? [])} />

          {!!categories.data?.length && address && <NearbySection categories={categories.data} cityId={address.cityId} />}

          <FavoritesSection />
        </>
      )}
    </TabPage>
  );
}
