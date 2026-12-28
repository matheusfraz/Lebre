import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { spacing } from '@/theme';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

interface HeaderProps {
  title?: string;
  /** Beside the title, e.g. the photo of the person on the other side of a chat. */
  avatar?: ReactNode;
  /** Makes the avatar and the title one button, e.g. to open that person's profile. */
  onTitlePress?: () => void;
  titlePressLabel?: string;
  right?: ReactNode;
  back?: boolean;
  /** Color of the title, over a colored top. */
  color?: string;
  /** A smaller back button, where the top is short. */
  small?: boolean;
}

/** Back button (square sticker), optional title (with an avatar) and a right-side action. */
export function Header({ title, avatar, onTitlePress, titlePressLabel, right, back = true, color, small }: HeaderProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
      {back ? (
        <IconButton
          icon={ArrowLeft}
          size={small ? 44 : undefined}
          label="Voltar"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      ) : (
        <View />
      )}
      {title && avatar ? (
        <Pressable
          onPress={onTitlePress}
          disabled={!onTitlePress}
          accessibilityRole={onTitlePress ? 'button' : 'header'}
          accessibilityLabel={onTitlePress ? titlePressLabel : title}
          style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            {avatar}
            <AppText variant="h2" color={color} style={{ flex: 1 }} numberOfLines={1}>
              {title}
            </AppText>
          </View>
        </Pressable>
      ) : title ? (
        <AppText variant="h2" color={color} accessibilityRole="header" style={{ flex: 1 }} numberOfLines={1}>
          {title}
        </AppText>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {right ?? <View />}
    </View>
  );
}
