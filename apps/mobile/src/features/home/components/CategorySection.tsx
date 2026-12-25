import type { Category } from '@lebre/shared';
import { router } from 'expo-router';
import { LayoutGrid } from 'lucide-react-native';
import { useState } from 'react';
import { Loading, SectionHeader } from '@/components';
import { CategoryTile, IconTileButton, TileGrid } from '@/features/orders/components/CategoryTile';

/** Two lines of four, the last place being "Ver todas". */
const SHOWN = 7;

/** The categories on the home screen: the first ones, and all of them after "Ver todas". `categories` is undefined while loading. */
export function CategorySection({ categories }: { categories?: Category[] }) {
  const [all, setAll] = useState(false);
  const cut = !all && !!categories && categories.length > SHOWN + 1;
  return (
    <>
      <SectionHeader title="Categorias" action={all ? 'Ver menos' : undefined} onAction={() => setAll(false)} />
      {!categories ? (
        <Loading />
      ) : (
        <TileGrid>
          {(cut ? categories.slice(0, SHOWN) : categories).map((c) => (
            <CategoryTile
              key={c.id}
              category={c}
              onPress={() => router.push({ pathname: '/professionals', params: { categoryId: c.id, name: c.name } })}
            />
          ))}
          {cut && <IconTileButton icon={LayoutGrid} label="Ver todas" onPress={() => setAll(true)} />}
        </TileGrid>
      )}
    </>
  );
}
