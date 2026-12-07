import { router } from 'expo-router';
import { Bell, ChevronDown, Heart, MapPin, Search, Zap } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, IconButton, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { CategoryTile } from '@/features/orders/components/CategoryTile';
import { useCategories } from '@/features/orders/api';
import { ProfessionalCard } from '@/features/professionals/components/ProfessionalCard';
import { useFavorites, useProfessionals } from '@/features/professionals/api';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { firstName } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

export function ClientHomeScreen() {
  const { me } = useSession();
  const categories = useCategories();
  const { address } = useSelectedAddress();
  const featured = categories.data?.[0];
  const favorites = useFavorites();
  const nearby = useProfessionals({ categoryId: featured?.id, latitude: address?.latitude, longitude: address?.longitude });

  return (
    <Screen onRefresh={() => Promise.all([categories.refetch(), nearby.refetch()])} refreshing={categories.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel="Abrir meu perfil" hitSlop={6}>
          <Avatar name={me?.name} photoUrl={me?.photoUrl} size={52} round />
        </Pressable>
        <View style={{ flex: 1 }}>
          <AppText variant="small" color={colors.muted}>
            Olá{me?.name ? `, ${firstName(me.name)}` : ''} 👋
          </AppText>
          <Pressable onPress={() => router.push('/addresses/pick')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityRole="button" accessibilityLabel={address ? `Endereço: ${address.text}. Trocar endereço` : 'Adicionar endereço'}>
            <MapPin size={16} color={colors.purple} strokeWidth={2.75} />
            <AppText variant="h3" numberOfLines={1} style={{ flexShrink: 1 }}>
              {address ? address.text : 'Adicionar endereço'}
            </AppText>
            <ChevronDown size={18} color={colors.ink} strokeWidth={2.75} />
          </Pressable>
        </View>
        <IconButton icon={Bell} label="Notificações" size={48} onPress={() => router.push('/orders')} />
      </View>

      <AppText variant="h1">
        Do que você{'\n'}precisa <AppText variant="h1" color={colors.purple}>hoje?</AppText>
      </AppText>

      <Pressable onPress={() => router.push('/orders/new')} accessibilityRole="search">
        <Sticker contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, height: 58 }}>
          <Search size={22} color={colors.ink} strokeWidth={2.75} />
          <AppText color={colors.subtle}>Ex: trocar chuveiro, pintar quarto…</AppText>
        </Sticker>
      </Pressable>

      <Pressable onPress={() => router.push({ pathname: '/orders/new', params: { urgent: '1' } })} accessibilityRole="button">
        <Sticker color={colors.yellow} contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg }}>
          <View style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Zap size={26} color={colors.yellow} fill={colors.yellow} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="h3">Precisa pra já?</AppText>
            <AppText variant="small">Pedido urgente: os profissionais são avisados primeiro.</AppText>
          </View>
        </Sticker>
      </Pressable>

      <SectionHeader title="Categorias" />
      {categories.isLoading ? (
        <Loading />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
          {categories.data?.map((c) => (
            <CategoryTile key={c.id} category={c} onPress={() => router.push({ pathname: '/professionals', params: { categoryId: c.id, name: c.name } })} />
          ))}
        </View>
      )}

      {featured && address && (
        <>
          <SectionHeader
            title="Perto de você"
            action="Ver todos"
            onAction={() => router.push({ pathname: '/professionals', params: { categoryId: featured.id, name: featured.name } })}
          />
          {nearby.isLoading ? <Loading /> : nearby.data?.slice(0, 3).map((p) => <ProfessionalCard key={p.id} pro={p} category={featured.name} />)}
        </>
      )}

      <SectionHeader title="Seus favoritos" />
      {favorites.isLoading ? (
        <Loading />
      ) : favorites.data?.length ? (
        favorites.data.map((p) => <ProfessionalCard key={p.id} pro={p} />)
      ) : (
        <Sticker shadow={false} contentStyle={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Heart size={22} color={colors.danger} strokeWidth={2.5} />
          <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
            Toque no coração no perfil de um profissional para salvar ele aqui.
          </AppText>
        </Sticker>
      )}
    </Screen>
  );
}
