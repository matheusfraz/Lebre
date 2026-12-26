import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { categoryStyle, colors } from '@/theme';

interface IconTileProps {
  icon: LucideIcon;
  color?: string;
  size?: number;
}

/** Small outlined square with an icon, at the start of a row or on the corner of a photo. */
export function IconTile({ icon: Icon, color = colors.yellow, size = 46 }: IconTileProps) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={Math.round(size * 0.5)} color={colors.ink} strokeWidth={2.5} />
    </View>
  );
}

/** The same, with the icon and color of a category. */
export function CategoryIcon({ slug, size }: { slug: string; size?: number }) {
  return <IconTile {...categoryStyle(slug)} size={size} />;
}

/** A category in a list of orders: the black icon in a lilac circle of the home screen. */
export function CategoryCircle({ slug, size = 48 }: { slug: string; size?: number }) {
  const { icon: Icon } = categoryStyle(slug);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.purpleLight,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={Math.round(size * 0.46)} color={colors.ink} strokeWidth={2.3} />
    </View>
  );
}
