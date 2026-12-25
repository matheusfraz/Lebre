import type { Category } from '@lebre/shared';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components';
import { border, categoryStyle, colors, radius } from '@/theme';

/** Between the tiles. */
const LINE = 1.5;

/** One panel with the tiles below, four to a line. */
export function TileGrid({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        borderRadius: radius.lg,
        borderWidth: border.width,
        borderColor: border.color,
        backgroundColor: colors.white,
        overflow: 'hidden',
      }}
    >
      {/* Every tile draws the line at its right and bottom; the ones at the edges of the panel stay outside it. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginRight: -LINE, marginBottom: -LINE }}>{children}</View>
    </View>
  );
}

interface IconTileButtonProps {
  icon: LucideIcon;
  label: string;
  color?: string;
  onPress?: () => void;
  selected?: boolean;
}

/** A tile of the panel: an icon with its name below. */
export function IconTileButton({ icon: Icon, label, color = colors.white, onPress, selected }: IconTileButtonProps) {
  const { width } = useWindowDimensions();
  const ink = selected ? colors.white : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({
        width: '25%',
        minHeight: 92,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingVertical: 10,
        borderRightWidth: LINE,
        borderBottomWidth: LINE,
        borderColor: border.color,
        backgroundColor: selected ? colors.purple : color,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon size={27} color={ink} strokeWidth={2.25} />
      {/* Long names ("Marido de aluguel") wrap to a second line; the longest single words need smaller letters on small phones. */}
      <AppText
        variant="small"
        center
        numberOfLines={2}
        maxFontSizeMultiplier={1.1}
        color={ink}
        style={{ alignSelf: 'stretch', fontSize: width < 360 ? 11.5 : 12.5, lineHeight: 16, fontWeight: '700' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

interface CategoryTileProps {
  category: Pick<Category, 'name' | 'slug'>;
  onPress?: () => void;
  selected?: boolean;
}

/** The tile of a category, in its soft color (home screen, order form, categories of a professional). */
export function CategoryTile({ category, ...rest }: CategoryTileProps) {
  const { icon, softColor } = categoryStyle(category.slug);
  return <IconTileButton icon={icon} color={softColor} label={category.name} {...rest} />;
}
