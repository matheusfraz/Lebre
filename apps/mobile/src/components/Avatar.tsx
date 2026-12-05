import { initials } from '@lebre/shared';
import { Image } from 'expo-image';
import { View } from 'react-native';
import { colors, radius } from '@/theme';
import { AppText } from './AppText';

const tints = [colors.category.yellow, colors.category.mint, colors.category.lilac, colors.category.sky, colors.category.coral, colors.category.pink];

function tintFor(seed: string): string {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return tints[Math.abs(hash) % tints.length];
}

interface AvatarProps {
  name?: string | null;
  photoUrl?: string | null;
  size?: number;
  round?: boolean;
}

/** Photo, or initials on a soft color square (as in the concept cards). */
export function Avatar({ name, photoUrl, size = 64, round }: AvatarProps) {
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : Math.min(radius.lg, size * 0.3), borderWidth: 2.5, borderColor: colors.ink };
  if (photoUrl) return <Image source={{ uri: photoUrl }} style={shape} contentFit="cover" />;
  return (
    <View style={[shape, { backgroundColor: tintFor(name ?? '?'), alignItems: 'center', justifyContent: 'center' }]}>
      <AppText style={{ fontSize: size * 0.34, fontWeight: '900' }}>{initials(name)}</AppText>
    </View>
  );
}
