import { Camera } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Avatar } from '@/components';
import { border, colors } from '@/theme';

/** Yellow ring around the photo. */
const RING = 6;
const CAMERA = 40;

const circle = (size: number) =>
  ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }) as const;

interface ProfilePhotoProps {
  name: string | null;
  photoUrl: string | null;
  /** Diameter with the ring. */
  size: number;
  /** Only on my own profile: opens the gallery, with a camera button on the corner. */
  onPress?: () => void;
  busy?: boolean;
}

/** The photo at the top of a profile, in a yellow ring with the black outline of the brand. */
export function ProfilePhoto({ name, photoUrl, size, onPress, busy }: ProfilePhotoProps) {
  const inside = size - 2 * border.width;
  const photo = (
    // The outlines are black circles behind, not borders: over a photo, a border leaves a white thread on the iPhone.
    <View style={[circle(size), { backgroundColor: border.color }]}>
      <View style={[circle(inside), { backgroundColor: colors.yellow }]}>
        <View style={[circle(inside - 2 * RING), { backgroundColor: border.color }]}>
          <Avatar name={name} photoUrl={photoUrl} size={inside - 2 * (RING + border.width)} round />
        </View>
      </View>
    </View>
  );
  if (!onPress) return photo;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={photoUrl ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
    >
      {photo}
      <View style={[circle(CAMERA), { position: 'absolute', right: 0, bottom: 0, backgroundColor: border.color }]}>
        <View style={[circle(CAMERA - 2 * border.width), { backgroundColor: colors.star }]}>
          {busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Camera size={18} color={colors.ink} strokeWidth={2.5} />}
        </View>
      </View>
    </Pressable>
  );
}
