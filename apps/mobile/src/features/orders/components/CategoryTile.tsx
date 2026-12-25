import type { Category } from '@lebre/shared';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components';
import { border, categoryStyle, colors } from '@/theme';

const CIRCLE_COLOR = '#DDD3FF';
/** Smaller than the one of cards and buttons, to suit the size of the circle. */
const SHADOW = 3;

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

/** An icon in a round sticker with its name below. It is purple when selected and sinks into its shadow when pressed. */
export function IconTileButton({ icon: Icon, label, onPress, selected }: IconTileButtonProps) {
  const small = useWindowDimensions().width < 360;
  const size = small ? 56 : 64;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={{ width: '25%', alignItems: 'center', gap: 7 }}
    >
      {({ pressed }) => (
        <>
          <View>
            <View
              style={{
                position: 'absolute',
                top: SHADOW,
                left: SHADOW,
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: colors.ink,
              }}
            />
            <View
              style={{
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: border.width,
                borderColor: border.color,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? colors.purple : CIRCLE_COLOR,
                transform: pressed ? [{ translateX: SHADOW - 1 }, { translateY: SHADOW - 1 }] : [],
              }}
            >
              <Icon size={27} color={selected ? colors.white : colors.ink} strokeWidth={2.1} />
            </View>
          </View>
          {/* Long names ("Marido de aluguel") wrap to a second line; the longest single words need smaller letters on small phones. */}
          <AppText
            variant="small"
            center
            numberOfLines={2}
            maxFontSizeMultiplier={1.1}
            color={colors.ink}
            style={{ alignSelf: 'stretch', fontSize: small ? 11.5 : 13, lineHeight: 17, fontWeight: '700' }}
          >
            {label}
          </AppText>
        </>
      )}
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
