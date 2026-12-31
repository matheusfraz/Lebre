import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { colors } from '@/theme';
import { Sticker } from './Sticker';
import { Tappable } from './Tappable';

interface IconButtonProps {
  icon: LucideIcon;
  onPress?: () => void;
  label: string;
  color?: string;
  iconColor?: string;
  size?: number;
  dot?: boolean;
  /** Fill the icon with this color (e.g. a red heart when on). */
  iconFill?: string;
}

/** Round white button: back, favorite, notifications, chat. */
export function IconButton({
  icon: Icon,
  onPress,
  label,
  color = colors.white,
  iconColor = colors.ink,
  size = 44,
  dot,
  iconFill,
}: IconButtonProps) {
  return (
    <Tappable to={0.9} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <Sticker
        color={color}
        shadow={false}
        rounded={size / 2}
        contentStyle={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon size={size * 0.46} color={iconColor} fill={iconFill ?? 'none'} strokeWidth={2.5} />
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
    </Tappable>
  );
}
