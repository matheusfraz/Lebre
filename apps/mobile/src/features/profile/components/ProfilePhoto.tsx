import { Camera } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Avatar } from '@/components';
import { border, colors } from '@/theme';

/** Yellow ring around the photo. */
const RING = 6;

interface ProfilePhotoProps {
  name: string | null;
  photoUrl: string | null;
  /** Diameter with the ring. */
  size: number;
  /** Only on my own profile: opens the gallery, with a camera button on the corner. */
  onPress?: () => void;
  busy?: boolean;
}

/** The photo at the top of a profile, in a yellow ring. */
export function ProfilePhoto({ name, photoUrl, size, onPress, busy }: ProfilePhotoProps) {
  const photo = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: border.width,
        borderColor: border.color,
        backgroundColor: colors.yellow,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Avatar name={name} photoUrl={photoUrl} size={size - 2 * (RING + border.width)} round />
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
      <View
        style={{
          position: 'absolute',
          right: -5,
          top: 2,
          width: 34,
          height: 34,
          borderRadius: 17,
          borderWidth: border.width,
          borderColor: border.color,
          backgroundColor: colors.white,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Camera size={16} color={colors.ink} strokeWidth={2.5} />}
      </View>
    </Pressable>
  );
}
