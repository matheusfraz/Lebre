import { Camera } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Avatar } from '@/components';
import { colors } from '@/theme';

interface ProfilePhotoProps {
  name: string | null;
  photoUrl: string | null;
  size: number;
  round?: boolean;
  onPress: () => void;
  busy?: boolean;
}

/** My own photo: it opens the gallery, with a camera button on its corner. */
export function ProfilePhoto({ name, photoUrl, size, round, onPress, busy }: ProfilePhotoProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={photoUrl ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
    >
      <Avatar name={name} photoUrl={photoUrl} size={size} round={round} />
      <View
        style={{
          position: 'absolute',
          right: -6,
          bottom: -4,
          width: 32,
          height: 32,
          borderRadius: 16,
          borderWidth: 2.5,
          borderColor: colors.ink,
          backgroundColor: colors.yellow,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Camera size={16} color={colors.ink} strokeWidth={2.5} />}
      </View>
    </Pressable>
  );
}
