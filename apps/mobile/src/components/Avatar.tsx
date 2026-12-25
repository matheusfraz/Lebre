import { initials } from '@lebre/shared';
import { Image } from 'expo-image';
import { UserX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { colors, radius } from '@/theme';
import { AppText } from './AppText';

const tints = [
  colors.category.yellow,
  colors.category.mint,
  colors.category.lilac,
  colors.category.sky,
  colors.category.coral,
  colors.category.pink,
];

/** Color behind the initials of a person without a photo: always the same for a name. */
export function avatarTint(name?: string | null): string {
  const seed = name ?? '?';
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return tints[Math.abs(hash) % tints.length];
}

interface AvatarProps {
  name?: string | null;
  photoUrl?: string | null;
  size?: number;
  round?: boolean;
  /** Color behind the initials, in place of the one of the name. */
  tint?: string;
  /** The person deleted the account: a gray square with a crossed-out person, never initials. */
  deleted?: boolean;
}

/** Photo, or initials on a soft color square (as in the concept cards). */
export function Avatar({ name, photoUrl, size = 64, round, tint, deleted }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const shape = {
    width: size,
    height: size,
    borderRadius: round ? size / 2 : Math.min(radius.lg, size * 0.3),
    borderWidth: 2.5,
    borderColor: colors.ink,
  };
  if (deleted) {
    return (
      <View style={[shape, { backgroundColor: colors.gridLine, alignItems: 'center', justifyContent: 'center' }]}>
        <UserX size={Math.round(size * 0.45)} color={colors.muted} strokeWidth={2.5} />
      </View>
    );
  }
  // A photo that does not load (broken file, no internet) falls back to the initials: the square is never empty.
  if (photoUrl && failedUrl !== photoUrl) {
    return <Image source={{ uri: photoUrl }} style={shape} contentFit="cover" onError={() => setFailedUrl(photoUrl)} />;
  }
  return (
    <View style={[shape, { backgroundColor: tint ?? avatarTint(name), alignItems: 'center', justifyContent: 'center' }]}>
      {/* The line height follows the font size: the body line height would cut the letters in half on iOS. */}
      <AppText
        style={{
          fontSize: Math.round(size * 0.34),
          lineHeight: Math.round(size * 0.34 * 1.2),
          fontWeight: '900',
          includeFontPadding: false,
        }}
      >
        {initials(name)}
      </AppText>
    </View>
  );
}
