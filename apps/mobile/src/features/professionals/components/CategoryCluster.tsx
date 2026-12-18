import type { Category } from '@lebre/shared';
import { View } from 'react-native';
import { categoryStyle, colors } from '@/theme';

/** Box the cluster always fills, the size of the card's avatar, so names line up whatever the count. */
const BOX = { width: 68, height: 64 };
const SHADOW = 3;

/**
 * Where each tile sits for 1, 2 or 3 categories: one big tile, two crossing on the diagonal,
 * or two on top and one below in the middle. Later tiles sit on top of earlier ones.
 */
const LAYOUTS: Record<1 | 2 | 3, { size: number; spots: { left: number; top: number }[] }> = {
  1: { size: 48, spots: [{ left: 10, top: 6 }] },
  2: {
    size: 38,
    spots: [
      { left: 2, top: 0 },
      { left: 27, top: 23 },
    ],
  },
  3: {
    size: 31,
    spots: [
      { left: 0, top: 0 },
      { left: 34, top: 0 },
      { left: 17, top: 29 },
    ],
  },
};

/**
 * The icons of a professional's categories (up to 3) packed at the end of a card, in the colors of the
 * profile's icons, each a small sticker with its own shadow.
 */
export function CategoryCluster({ categories }: { categories: Pick<Category, 'id' | 'name' | 'slug'>[] }) {
  const shown = categories.slice(0, 3);
  if (!shown.length) return null;
  const { size, spots } = LAYOUTS[shown.length as 1 | 2 | 3];
  return (
    <View style={BOX} accessible accessibilityLabel={shown.map((c) => c.name).join(', ')}>
      {shown.map((c, i) => {
        const { icon: Icon, color } = categoryStyle(c.slug);
        const tile = {
          position: 'absolute' as const,
          left: spots[i].left,
          top: spots[i].top,
          width: size,
          height: size,
          borderRadius: size * 0.28,
        };
        return (
          <View key={c.id} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} pointerEvents="none">
            <View style={[tile, { left: tile.left + SHADOW, top: tile.top + SHADOW, backgroundColor: colors.ink }]} />
            <View
              style={[
                tile,
                { backgroundColor: color, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
              ]}
            >
              <Icon size={size * 0.52} color={colors.ink} strokeWidth={2.5} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
