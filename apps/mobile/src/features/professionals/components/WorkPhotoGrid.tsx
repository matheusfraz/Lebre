import type { WorkPhoto } from '@lebre/shared';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { border, colors, radius, spacing } from '@/theme';

interface WorkPhotoGridProps {
  photos: WorkPhoto[];
  onPress: (index: number) => void;
  /** What a tap does, for screen readers ("Ampliar foto"). */
  actionLabel: string;
  /** The last square, e.g. to add another photo. */
  children?: ReactNode;
}

const HALF = { width: '46%', flexGrow: 1 } as const;

/** Work photos two by two, each with its caption under it. With an odd number the first takes the whole line. */
export function WorkPhotoGrid({ photos, onPress, actionLabel, children }: WorkPhotoGridProps) {
  const odd = (photos.length + (children ? 1 : 0)) % 2 === 1;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'stretch' }}>
      {photos.map((photo, i) => {
        const wide = odd && i === 0;
        return (
          <Pressable
            key={photo.id}
            onPress={() => onPress(i)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`${actionLabel} ${i + 1} de ${photos.length}${photo.caption ? `: ${photo.caption}` : ''}`}
            style={({ pressed }) => [wide ? { width: '100%' } : HALF, { opacity: pressed ? 0.85 : 1 }]}
          >
            {/* The outline is a black shape behind the photo, not a border: next to a border, the phone leaves a thin light line. */}
            <View style={{ flex: 1, backgroundColor: border.color, borderRadius: radius.md, padding: border.width }}>
              <View style={{ flex: 1, borderRadius: radius.md - border.width, overflow: 'hidden', backgroundColor: border.color }}>
                {/* Without a caption the photo also fills the space of the caption beside it. */}
                <View style={{ flexGrow: photo.caption ? 0 : 1 }}>
                  <View style={{ width: '100%', aspectRatio: wide ? 16 / 9 : 1 }} />
                  <Image source={{ uri: photo.thumbUrl }} contentFit="cover" style={StyleSheet.absoluteFill} />
                </View>
                {photo.caption && (
                  <View
                    style={{
                      flexGrow: 1,
                      marginTop: border.width,
                      paddingHorizontal: 10,
                      paddingVertical: spacing.sm,
                      backgroundColor: colors.white,
                    }}
                  >
                    <AppText variant="small" numberOfLines={2}>
                      {photo.caption}
                    </AppText>
                  </View>
                )}
              </View>
            </View>
          </Pressable>
        );
      })}
      {children && <View style={odd && photos.length === 0 ? { width: '100%' } : HALF}>{children}</View>}
    </View>
  );
}
