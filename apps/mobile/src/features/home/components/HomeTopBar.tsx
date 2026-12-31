import { router } from 'expo-router';
import { ChevronDown, MapPin } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar } from '@/components';
import { useSession } from '@/features/auth/session';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { firstName } from '@/lib/format';
import { border, colors, spacing } from '@/theme';

/** Diameter of my photo, with its outline. */
const PHOTO = 50;

/** First line of the home screen: my photo, the address I am looking around, and the bell. */
export function HomeTopBar() {
  const { me } = useSession();
  const { address } = useSelectedAddress();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Pressable onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel="Abrir meu perfil" hitSlop={6}>
        {/* The outline is a black circle behind, as on the profile: over a photo, a border leaves a white thread on the iPhone. */}
        <View style={{ padding: border.width, borderRadius: PHOTO, backgroundColor: border.color }}>
          <Avatar name={me?.name} photoUrl={me?.photoUrl} size={PHOTO - 2 * border.width} round />
        </View>
      </Pressable>
      <View style={{ flex: 1 }}>
        <AppText variant="small" color={colors.purpleSoft}>
          Olá{me?.name ? `, ${firstName(me.name)}` : ''}
        </AppText>
        <Pressable
          onPress={() => router.push('/addresses/pick')}
          hitSlop={6}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          accessibilityRole="button"
          accessibilityLabel={address ? `Endereço: ${address.text}. Trocar endereço` : 'Adicionar endereço'}
        >
          <MapPin size={16} color={colors.yellow} strokeWidth={2.75} />
          <AppText variant="h3" color={colors.white} numberOfLines={1} style={{ flexShrink: 1 }}>
            {address ? address.text : 'Adicionar endereço'}
          </AppText>
          <ChevronDown size={18} color={colors.white} strokeWidth={2.75} />
        </Pressable>
      </View>
      <NotificationBell />
    </View>
  );
}
