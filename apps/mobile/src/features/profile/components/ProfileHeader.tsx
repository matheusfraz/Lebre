import { BadgeCheck, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, FittedText } from '@/components';
import { colors, spacing } from '@/theme';
import { ProfilePhoto } from './ProfilePhoto';

const PHOTO = 132;

interface ProfileHeaderProps {
  name: string | null;
  photoUrl: string | null;
  verified?: boolean;
  /** "Atende em …" for a professional, or the city of the address. Never the street. */
  city: string | null;
  since: string | null;
  /** Whether a professional takes new services now, or "Cliente". */
  badge: ReactNode;
  /** Only on my own profile, to change the photo. */
  onPhotoPress?: () => void;
  photoBusy?: boolean;
}

/** Who the person is, on the colored top of every profile, mine or not: photo, name, city and since when. */
export function ProfileHeader({ name, photoUrl, verified, city, since, badge, onPhotoPress, photoBusy }: ProfileHeaderProps) {
  return (
    <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xs }}>
      <ProfilePhoto name={name} photoUrl={photoUrl} size={PHOTO} onPress={onPhotoPress} busy={photoBusy} />
      <View style={{ alignItems: 'center', gap: 4, alignSelf: 'stretch' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <AppText
            variant="h1"
            color={colors.white}
            numberOfLines={2}
            style={{ flexShrink: 1, fontSize: 28, lineHeight: 34, textAlign: 'center' }}
          >
            {name ?? 'Usuário do Lebre'}
          </AppText>
          {verified && (
            <BadgeCheck size={25} color={colors.purple} fill={colors.white} strokeWidth={2.2} accessibilityLabel="Documentos verificados" />
          )}
        </View>
        {city && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <MapPin size={16} color={colors.white} strokeWidth={2.5} />
            <FittedText color={colors.white}>{city}</FittedText>
          </View>
        )}
        {since && (
          <AppText variant="small" color={colors.purpleSoft} center>
            No Lebre desde {new Date(since).getFullYear()}
          </AppText>
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}>{badge}</View>
    </View>
  );
}
