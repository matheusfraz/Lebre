import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Camera, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { PHOTO_PICKER_OPTIONS } from '@/lib/photo-picker';
import { colors, radius, spacing } from '@/theme';

const SIZE = 84;

/** Photos picked from the gallery, up to `max`: small previews with an X to take one out, and a dashed camera square to add. */
export function PhotoField({ photos, onChange, max }: { photos: string[]; onChange: (photos: string[]) => void; max: number }) {
  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({
      ...PHOTO_PICKER_OPTIONS,
      allowsMultipleSelection: true,
      selectionLimit: max - photos.length,
    });
    if (!result.canceled) onChange([...new Set([...photos, ...result.assets.map((a) => a.uri)])].slice(0, max));
  }

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
      {photos.map((uri) => (
        <View key={uri}>
          <Image
            source={{ uri }}
            style={{ width: SIZE, height: SIZE, borderRadius: radius.md, borderWidth: 2.5, borderColor: colors.ink }}
          />
          <Pressable
            onPress={() => onChange(photos.filter((x) => x !== uri))}
            accessibilityRole="button"
            accessibilityLabel="Remover foto"
            hitSlop={8}
            style={{ position: 'absolute', top: -8, right: -8, backgroundColor: colors.ink, borderRadius: 12, padding: 3 }}
          >
            <X size={14} color={colors.white} />
          </Pressable>
        </View>
      ))}
      {photos.length < max && (
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Adicionar foto">
          <View
            style={{
              width: SIZE,
              height: SIZE,
              borderRadius: radius.md,
              borderWidth: 2.5,
              borderStyle: 'dashed',
              borderColor: colors.ink,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.white,
            }}
          >
            <Camera size={26} color={colors.ink} strokeWidth={2.5} />
          </View>
        </Pressable>
      )}
    </View>
  );
}
