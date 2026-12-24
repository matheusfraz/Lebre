import type { Category } from '@lebre/shared';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components';
import { border, categoryStyle, colors, radius } from '@/theme';

/** Holds the tiles below, four to a line. */
export function TileGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 14 }}>{children}</View>;
}

interface IconTileButtonProps {
  icon: LucideIcon;
  label: string;
  color?: string;
  onPress?: () => void;
  selected?: boolean;
}

/** A tile with an icon and its name below. */
export function IconTileButton({ icon: Icon, label, color = colors.white, onPress, selected }: IconTileButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({ width: '25%', paddingHorizontal: 6, gap: 6, opacity: pressed ? 0.7 : 1 })}
    >
      <View
        style={{
          height: 66,
          borderRadius: radius.md + 2,
          borderWidth: border.width,
          borderColor: border.color,
          backgroundColor: selected ? colors.purple : color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={28} color={selected ? colors.white : colors.ink} strokeWidth={2.5} />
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

/** The tile of a category, in its color (home screen, order form, categories of a professional). */
export function CategoryTile({ category, ...rest }: CategoryTileProps) {
  return <IconTileButton {...categoryStyle(category.slug)} label={category.name} {...rest} />;
}
