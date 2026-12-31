import { Image } from 'expo-image';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';

interface PhotoViewerProps {
  photos: string[];
  /** The one on screen, or null while closed. */
  open: number | null;
  onChange: (open: number | null) => void;
  /** Under each photo, in the same order. */
  captions?: (string | null)[];
  /** Beside the close button, about the photo on screen. */
  action?: ReactNode;
}

/** Photos full screen, one at a time. */
export function PhotoViewer({ photos, open, onChange, captions, action }: PhotoViewerProps) {
  const { width, height } = useWindowDimensions();
  const total = photos.length;
  const go = (step: number) => open !== null && onChange((open + step + total) % total);
  const caption = open === null ? null : captions?.[open];

  return (
    <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => onChange(null)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(17,17,20,0.94)', alignItems: 'center', justifyContent: 'center' }}>
        <Pressable onPress={() => onChange(null)} style={StyleSheet.absoluteFill} accessibilityLabel="Fechar" />
        {open !== null && (
          <Image
            source={{ uri: photos[open] }}
            contentFit="contain"
            accessibilityLabel={caption ?? undefined}
            style={{ width: Math.min(width, 720), height: height * (captions ? 0.6 : 0.72) }}
          />
        )}

        <View
          style={{
            position: 'absolute',
            top: spacing.xxl + spacing.lg,
            left: spacing.lg,
            right: spacing.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <AppText variant="h3" color={colors.white} style={{ flex: 1 }}>
            {open !== null ? `${open + 1} de ${total}` : ''}
          </AppText>
          {action}
          <ViewerButton icon={X} label="Fechar foto" onPress={() => onChange(null)} />
        </View>

        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            bottom: spacing.xxl + spacing.lg,
            left: spacing.xl,
            right: spacing.xl,
            alignItems: 'center',
            gap: spacing.lg,
          }}
        >
          {caption && (
            <AppText variant="h3" color={colors.white} center maxFontSizeMultiplier={1.3}>
              {caption}
            </AppText>
          )}
          {total > 1 && (
            <View style={{ flexDirection: 'row', gap: spacing.xl }}>
              <ViewerButton icon={ChevronLeft} label="Foto anterior" onPress={() => go(-1)} />
              <ViewerButton icon={ChevronRight} label="Próxima foto" onPress={() => go(1)} />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

export function ViewerButton({ icon: Icon, label, onPress }: { icon: typeof X; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={{
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.white,
        borderWidth: 2.5,
        borderColor: colors.ink,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={24} color={colors.ink} strokeWidth={2.5} />
    </Pressable>
  );
}
