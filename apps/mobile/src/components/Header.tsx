import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { spacing } from '@/theme';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

interface HeaderProps {
  title?: string;
  right?: ReactNode;
  back?: boolean;
}

/** Back button (square sticker), optional title and a right-side action. */
export function Header({ title, right, back = true }: HeaderProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
      {back ? (
        <IconButton icon={ArrowLeft} label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      ) : (
        <View />
      )}
      {title ? (
        <AppText variant="h2" style={{ flex: 1 }} numberOfLines={1}>
          {title}
        </AppText>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {right ?? <View />}
    </View>
  );
}
