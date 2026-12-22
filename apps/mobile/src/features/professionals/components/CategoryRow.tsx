import type { Category } from '@lebre/shared';
import { View } from 'react-native';
import { categoryStyle, colors } from '@/theme';

const SIZE = 28;
const GAP = 6;
const SHADOW = 2;

/**
 * The icons of a professional's categories (up to 3) side by side, in the colors of the profile's icons,
 * each a small sticker with its own shadow. Named for screen readers.
 */
export function CategoryRow({ categories }: { categories: Pick<Category, 'id' | 'name' | 'slug'>[] }) {
  const shown = categories.slice(0, 3);
  if (!shown.length) return null;
  return (
    <View
      style={{ flexDirection: 'row', gap: GAP, paddingRight: SHADOW, paddingBottom: SHADOW }}
      accessible
      accessibilityLabel={shown.map((c) => c.name).join(', ')}
    >
      {shown.map((c) => {
        const { icon: Icon, color } = categoryStyle(c.slug);
        const tile = { width: SIZE, height: SIZE, borderRadius: 8 };
        return (
          <View key={c.id} pointerEvents="none">
            <View style={[tile, { position: 'absolute', left: SHADOW, top: SHADOW, backgroundColor: colors.ink }]} />
            <View style={[tile, { backgroundColor: color, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }]}>
              <Icon size={16} color={colors.ink} strokeWidth={2.5} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
