import { initials } from '@lebre/shared';
import { Image } from 'expo-image';
import { UserX } from 'lucide-react-native';
import { useEffect, useState } from 'react';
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
function avatarTint(name?: string | null): string {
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

/** Waits before each new try at a photo that did not load. */
const RETRY_MS = [1_000, 4_000, 15_000, 60_000];

/**
 * A photo can fail once and be fine a moment later: on Android, two avatars that ask for a new photo at the same time
 * (home and profile, right after it is changed) can get in each other's way in the image cache. The tabs stay open,
 * so without another try the initials would stay until the app is closed.
 */
function useRetriedPhoto(url?: string | null) {
  const [failure, setFailure] = useState<{ url: string; times: number; waiting: boolean } | null>(null);
  const current = failure && failure.url === url ? failure : null;
  const waitMs = current?.waiting ? RETRY_MS[current.times - 1] : undefined;
  useEffect(() => {
    if (waitMs === undefined) return;
    const timer = setTimeout(() => setFailure((f) => f && { ...f, waiting: false }), waitMs);
    return () => clearTimeout(timer);
  }, [url, waitMs]);
  const times = current?.times ?? 0;
  return {
    show: !!url && !current?.waiting,
    /** A new key for each try: the image starts over. */
    key: `${url}#${times}`,
    onError: () => url && setFailure({ url, times: times + 1, waiting: true }),
  };
}

/** Photo, or initials on a soft color square (as in the concept cards). */
export function Avatar({ name, photoUrl, size = 64, round, tint, deleted }: AvatarProps) {
  const photo = useRetriedPhoto(photoUrl);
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
  if (photoUrl && photo.show) {
    return <Image key={photo.key} source={{ uri: photoUrl }} style={shape} contentFit="cover" onError={photo.onError} />;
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
