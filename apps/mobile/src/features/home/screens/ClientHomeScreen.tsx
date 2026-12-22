import { router } from 'expo-router';
import { Bell, ChevronDown, ChevronRight, Heart, MapPin, Plus, Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { AppText, Avatar, IconButton, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { CategoryTile } from '@/features/orders/components/CategoryTile';
import { useCategories } from '@/features/orders/api';
import { HowItWorksCarousel } from '../components/HowItWorksCarousel';
import { NameSearchResults } from '../components/NameSearchResults';
import { ProfessionalCard } from '@/features/professionals/components/ProfessionalCard';
import { NAME_SEARCH_MIN_CHARS, useFavorites, useProfessionals } from '@/features/professionals/api';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { firstName } from '@/lib/format';
import { colors, spacing } from '@/theme';

export function ClientHomeScreen() {
  const { me } = useSession();
  const categories = useCategories();
  const { address } = useSelectedAddress();
  const featured = categories.data?.[0];
  const favorites = useFavorites();
  const nearby = useProfessionals({ categoryId: featured?.id, cityId: address?.cityId });
  // Typing in the search bar swaps the home content for professionals found by name.
  const [search, setSearch] = useState('');
  const searching = search.trim().length >= NAME_SEARCH_MIN_CHARS;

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
          <Pressable
            onPress={() => router.push('/addresses/pick')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            accessibilityRole="button"
            accessibilityLabel={address ? `Endereço: ${address.text}. Trocar endereço` : 'Adicionar endereço'}
          >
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
        Do que você{'\n'}precisa{' '}
        <AppText variant="h1" color={colors.purple}>
          hoje?
        </AppText>
      </AppText>

      <Sticker contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, height: 58 }}>
        <Search size={22} color={colors.ink} strokeWidth={2.75} style={{ flexShrink: 0 }} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Buscar profissional pelo nome"
          placeholderTextColor={colors.subtle}
          accessibilityRole="search"
          accessibilityLabel="Buscar profissional pelo nome"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="search"
          style={[
            { flex: 1, minWidth: 0, fontSize: 17, color: colors.text, height: '100%' },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
          ]}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="Limpar busca" hitSlop={10}>
            <X size={20} color={colors.muted} strokeWidth={2.75} />
          </Pressable>
        )}
      </Sticker>

      {searching ? (
        <NameSearchResults text={search} />
      ) : (
        <>
          {/* Ordering without a name in mind: describe the service, pick the category, get quotes. */}
          <Pressable
            onPress={() => router.push('/orders/new')}
            accessibilityRole="button"
            accessibilityLabel="Fazer um pedido e receber orçamentos"
          >
            <Sticker contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: colors.ink,
                  backgroundColor: colors.purple,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={26} color={colors.white} strokeWidth={3} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="h3">Fazer um pedido</AppText>
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  Receba vários orçamentos
                </AppText>
              </View>
              <ChevronRight size={24} color={colors.ink} strokeWidth={2.75} />
            </Sticker>
          </Pressable>

          <HowItWorksCarousel />

          <SectionHeader title="Categorias" />
          {categories.isLoading ? (
            <Loading />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
              {categories.data?.map((c) => (
                <CategoryTile
                  key={c.id}
                  category={c}
                  onPress={() => router.push({ pathname: '/professionals', params: { categoryId: c.id, name: c.name } })}
                />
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
              {nearby.isLoading ? (
                <Loading />
              ) : (
                nearby.data?.slice(0, 3).map((p) => <ProfessionalCard key={p.id} pro={p} category={featured.name} />)
              )}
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
        </>
      )}
    </Screen>
  );
}
