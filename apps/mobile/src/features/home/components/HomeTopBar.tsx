import { router } from 'expo-router';
import { Bell, ChevronDown, MapPin } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar } from '@/components';
import { useSession } from '@/features/auth/session';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { firstName } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** First line of the home screen: my photo, the address I am looking around, and the bell. */
export function HomeTopBar() {
  const { me } = useSession();
  const { address } = useSelectedAddress();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Pressable onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel="Abrir meu perfil" hitSlop={6}>
        <Avatar name={me?.name} photoUrl={me?.photoUrl} size={46} round />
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
      <Pressable
        onPress={() => router.push('/orders')}
        accessibilityRole="button"
        accessibilityLabel="Notificações"
        hitSlop={8}
        style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}
      >
        <Bell size={25} color={colors.white} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}
