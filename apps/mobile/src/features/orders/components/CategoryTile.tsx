import type { Category } from '@lebre/shared';
import { Pressable, View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { categoryStyle, colors, radius } from '@/theme';

interface CategoryTileProps {
  category: Pick<Category, 'name' | 'slug'>;
  onPress?: () => void;
  selected?: boolean;
}

/** Colored square with the category icon and its name below (home grid, new order form). */
export function CategoryTile({ category, onPress, selected }: CategoryTileProps) {
  const { icon: Icon, color } = categoryStyle(category.slug);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={{ width: '25%', alignItems: 'center', gap: 6, paddingBottom: 12 }}
    >
      <Sticker
        color={selected ? colors.purple : color}
        rounded={radius.md}
        shadow={!selected}
        contentStyle={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon size={28} color={selected ? colors.white : colors.ink} strokeWidth={2.5} />
      </Sticker>
      <View style={{ paddingHorizontal: 2, alignSelf: 'stretch' }}>
        {/* Long names ("Marido de aluguel") wrap to a second line instead of running into the next tile. */}
        <AppText variant="small" center numberOfLines={2} style={{ fontWeight: '700' }}>
          {category.name}
        </AppText>
      </View>
    </Pressable>
  );
}
