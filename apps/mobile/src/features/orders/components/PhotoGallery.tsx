import { Image } from 'expo-image';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components';
import { colors, radius, spacing } from '@/theme';

interface PhotoGalleryProps {
  photos: string[];
}

/** Order photos as a grid of thumbnails. Tapping one opens it full screen. */
export function PhotoGallery({ photos }: PhotoGalleryProps) {
  const [open, setOpen] = useState<number | null>(null);
  const { width, height } = useWindowDimensions();

  if (!photos.length) return null;

  const viewerWidth = Math.min(width, 720);
  const total = photos.length;
  const go = (step: number) => setOpen((i) => (i === null ? i : (i + step + total) % total));

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {photos.map((uri, i) => (
          <Pressable
            key={uri}
            onPress={() => setOpen(i)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Ampliar foto ${i + 1} de ${total}`}
          >
            <Image
              source={{ uri }}
              contentFit="cover"
              style={{
                width: 96,
                height: 96,
                borderRadius: radius.md,
                borderWidth: 2.5,
                borderColor: colors.ink,
                backgroundColor: colors.lavender,
              }}
            />
          </Pressable>
        ))}
      </View>

      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: 'rgba(17,17,20,0.94)', alignItems: 'center', justifyContent: 'center' }}>
          <Pressable onPress={() => setOpen(null)} style={StyleSheet.absoluteFill} accessibilityLabel="Fechar" />
          {open !== null && (
            <Image source={{ uri: photos[open] }} contentFit="contain" style={{ width: viewerWidth, height: height * 0.72 }} />
          )}

          <View
            style={{
              position: 'absolute',
              top: spacing.xxl + spacing.lg,
              left: spacing.lg,
              right: spacing.lg,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <AppText variant="h3" color={colors.white}>
              {open !== null ? `${open + 1} de ${total}` : ''}
            </AppText>
            <ViewerButton icon={X} label="Fechar foto" onPress={() => setOpen(null)} />
          </View>

          {total > 1 && (
            <View style={{ position: 'absolute', bottom: spacing.xxl + spacing.lg, flexDirection: 'row', gap: spacing.xl }}>
              <ViewerButton icon={ChevronLeft} label="Foto anterior" onPress={() => go(-1)} />
              <ViewerButton icon={ChevronRight} label="Próxima foto" onPress={() => go(1)} />
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}

function ViewerButton({ icon: Icon, label, onPress }: { icon: typeof X; label: string; onPress: () => void }) {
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
