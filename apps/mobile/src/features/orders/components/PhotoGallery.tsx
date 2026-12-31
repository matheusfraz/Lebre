import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { PhotoViewer } from '@/components';
import { colors, radius, spacing } from '@/theme';

interface PhotoGalleryProps {
  photos: string[];
}

/** Order photos as a grid of thumbnails. Tapping one opens it full screen. */
export function PhotoGallery({ photos }: PhotoGalleryProps) {
  const [open, setOpen] = useState<number | null>(null);

  if (!photos.length) return null;

  const total = photos.length;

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

      <PhotoViewer photos={photos} open={open} onChange={setOpen} />
    </>
  );
}
