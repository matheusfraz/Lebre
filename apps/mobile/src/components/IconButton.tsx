import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { colors, radius } from '@/theme';
import { Sticker } from './Sticker';

interface IconButtonProps {
  icon: LucideIcon;
  onPress?: () => void;
  label: string;
  color?: string;
  iconColor?: string;
  size?: number;
  /** A circle without the shadow, over the colored top of a page. */
  round?: boolean;
  dot?: boolean;
  /** Fill the icon with this color (e.g. a red heart when on). */
  iconFill?: string;
}

/** Square sticker button (back, favorite, notifications, chat), or a circle over a colored top. */
export function IconButton({
  icon: Icon,
  onPress,
  label,
  color = colors.white,
  iconColor = colors.ink,
  size = 56,
  round,
  dot,
  iconFill,
}: IconButtonProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={round ? 4 : 6}>
      <Sticker
        color={color}
        shadow={!round}
        rounded={round ? size / 2 : radius.md}
        contentStyle={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon size={size * 0.42} color={iconColor} fill={iconFill ?? 'none'} strokeWidth={2.5} />
        {dot && (
          <View
            style={{
              position: 'absolute',
              top: 9,
              right: 9,
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: '#FF5A36',
              borderWidth: 2,
              borderColor: colors.white,
            }}
          />
        )}
      </Sticker>
    </Pressable>
  );
}
