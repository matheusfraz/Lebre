import type { Category } from '@lebre/shared';
import { router } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Chip, Hint, ListCard, Loading, PAGE_MARGIN, SectionHeader } from '@/components';
import { useProfessionals } from '@/features/professionals/api';
import { ProfessionalRow } from '@/features/professionals/components/ProfessionalRow';
import { categoryStyle, colors, spacing } from '@/theme';

/** "Ver todos" has the whole list. */
const SHOWN = 3;
/** Of the full list, so the page does not jump when another category loads. */
const LIST_HEIGHT = 224;

/** "Perto de você": the first professionals of the city in one category, picked from the pills above the list. */
export function NearbySection({ categories, cityId }: { categories: Category[]; cityId: number }) {
  const [pickedId, setPickedId] = useState<string>();
  const category = categories.find((c) => c.id === pickedId) ?? categories[0];
  const nearby = useProfessionals({ categoryId: category.id, cityId });
  return (
    <>
      <SectionHeader
        title="Perto de você"
        action="Ver todos"
        onAction={() => router.push({ pathname: '/professionals', params: { categoryId: category.id, name: category.name } })}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -PAGE_MARGIN, flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: PAGE_MARGIN, gap: spacing.sm }}
      >
        {categories.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            icon={categoryStyle(c.slug).icon}
            selected={c.id === category.id}
            onPress={() => setPickedId(c.id)}
          />
        ))}
      </ScrollView>
      {nearby.isLoading ? (
        <View style={{ height: LIST_HEIGHT, justifyContent: 'center' }}>
          <Loading />
        </View>
      ) : nearby.data?.length ? (
        <ListCard>
          {nearby.data.slice(0, SHOWN).map((p) => (
            <ProfessionalRow key={p.id} pro={p} category={category.name} />
          ))}
        </ListCard>
      ) : (
        <Hint
          icon={MapPin}
          color={colors.purple}
          text={
            nearby.isError
              ? 'Não foi possível carregar os profissionais. Puxe a tela para baixo para tentar de novo.'
              : `Ainda não há profissionais de ${category.name} na sua cidade.`
          }
        />
      )}
    </>
  );
}
