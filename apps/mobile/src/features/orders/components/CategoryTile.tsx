import type { Category } from '@lebre/shared';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components';
import { categoryStyle, colors } from '@/theme';

const CIRCLE = 64;
const CIRCLE_COLOR = '#DDD3FF';

/** The tiles below, four to a line. */
export function TileGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>{children}</View>;
}

interface IconTileButtonProps {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
  selected?: boolean;
}

/** An icon in a light circle with its name below. The circle is purple when selected. */
export function IconTileButton({ icon: Icon, label, onPress, selected }: IconTileButtonProps) {
  const { width } = useWindowDimensions();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({ width: '25%', alignItems: 'center', gap: 7, opacity: pressed ? 0.7 : 1 })}
    >
      <View
        style={{
          width: CIRCLE,
          height: CIRCLE,
          borderRadius: CIRCLE / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? colors.purple : CIRCLE_COLOR,
        }}
      >
        <Icon size={27} color={selected ? colors.white : colors.ink} strokeWidth={2.1} />
      </View>
      {/* Long names ("Marido de aluguel") wrap to a second line; the longest single words need smaller letters on small phones. */}
      <AppText
        variant="small"
        center
        numberOfLines={2}
        maxFontSizeMultiplier={1.1}
        color={colors.ink}
        style={{ alignSelf: 'stretch', fontSize: width < 360 ? 11.5 : 13, lineHeight: 17, fontWeight: '700' }}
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

/** The tile of a category (home screen, order form, categories of a professional). */
export function CategoryTile({ category, ...rest }: CategoryTileProps) {
  return <IconTileButton icon={categoryStyle(category.slug).icon} label={category.name} {...rest} />;
}
