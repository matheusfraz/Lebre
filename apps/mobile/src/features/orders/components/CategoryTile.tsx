import type { Category } from '@lebre/shared';
import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components';
import { border, colors, radius } from '@/theme';
import { CategoryDrawing } from './CategoryDrawing';

/** Holds the tiles below, four to a line. */
export function TileGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 14 }}>{children}</View>;
}

interface DrawingTileProps {
  /** Slug of a category, or `all`. */
  drawing: string;
  label: string;
  onPress?: () => void;
  selected?: boolean;
}

/** A white tile with a drawing and its name below. Selected, it looks like the slides of the home carousel: purple, with a white disc. */
export function DrawingTile({ drawing, label, onPress, selected }: DrawingTileProps) {
  const { width } = useWindowDimensions();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({ width: '25%', paddingHorizontal: 6, gap: 6, transform: pressed ? [{ scale: 0.95 }] : [] })}
    >
      <View
        style={{
          height: 78,
          borderRadius: radius.md + 2,
          borderWidth: border.width,
          borderColor: border.color,
          backgroundColor: selected ? colors.purple : colors.white,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CategoryDrawing slug={drawing} size={Math.min(62, Math.round(width * 0.16))} disc={selected ? colors.white : undefined} />
      </View>
      {/* Long names ("Marido de aluguel") wrap to a second line, over the margins of the tile. */}
      <View style={{ marginHorizontal: -5 }}>
        <AppText variant="small" center numberOfLines={2} style={{ fontSize: 13, lineHeight: 17, fontWeight: '700' }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

interface CategoryTileProps {
  category: Pick<Category, 'name' | 'slug'>;
  onPress?: () => void;
  selected?: boolean;
}

/** The tile of a category (home screen, order form, categories of a professional). */
export function CategoryTile({ category, ...rest }: CategoryTileProps) {
  return <DrawingTile drawing={category.slug} label={category.name} {...rest} />;
}
