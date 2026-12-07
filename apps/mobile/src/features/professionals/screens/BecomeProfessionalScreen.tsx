import { MAX_CATEGORIES_PER_PROFESSIONAL, SUBSCRIPTION_PRICE_STANDARD } from '@lebre/shared';
import { router } from 'expo-router';
import { Check, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Chip, Header, Loading, Screen, SectionHeader, Sticker, TextField } from '@/components';
import { CategoryTile } from '@/features/orders/components/CategoryTile';
import { useCategories } from '@/features/orders/api';
import { useAddresses } from '@/features/profile/api';
import { colors, spacing } from '@/theme';
import { useBecomeProfessional } from '../api';
import { useLocate } from '../hooks/useLocate';

const RADII = [5, 10, 15, 25];

export function BecomeProfessionalScreen() {
  const categories = useCategories();
  const addresses = useAddresses();
  const create = useBecomeProfessional();
  const [selected, setSelected] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [city, setCity] = useState('');
  const [radiusKm, setRadiusKm] = useState(15);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const { locating, locate: locatePhone } = useLocate();
  const [error, setError] = useState<string>();

  const base = coords ?? (addresses.data?.[0] ? { latitude: addresses.data[0].latitude, longitude: addresses.data[0].longitude } : null);
  const cityValue = city || addresses.data?.[0]?.city || '';

  async function locate() {
    try {
      const place = await locatePhone();
      setCoords({ latitude: place.latitude, longitude: place.longitude });
      if (place.city) setCity(place.city);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_CATEGORIES_PER_PROFESSIONAL ? s : [...s, id]));
  }

  async function submit() {
    if (!base) return setError('Informe de onde você atende.');
    setError(undefined);
    try {
      await create.mutateAsync({ description: description || undefined, baseLatitude: base.latitude, baseLongitude: base.longitude, city: cityValue, radiusKm, categoryIds: selected });
      // The new "Trabalho" tab holds the orders of the region, the quotes and the schedule.
      router.replace('/work');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen footer={<Button label="Criar meu perfil" icon={Check} onPress={submit} loading={create.isPending} disabled={!selected.length || !base || !cityValue} />}>
      <Header title="Trabalhar no Lebre" />
      <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: 4 }}>
        <AppText variant="h3">4 meses grátis</AppText>
        <AppText variant="small">
          Depois, R$ {SUBSCRIPTION_PRICE_STANDARD}/mês. Sem comissão: o cliente paga direto para você.
        </AppText>
      </Sticker>

      <SectionHeader title="O que você faz?" />
      <AppText variant="small" color={colors.muted}>
        Até {MAX_CATEGORIES_PER_PROFESSIONAL} categorias ({selected.length} de {MAX_CATEGORIES_PER_PROFESSIONAL}).
      </AppText>
      {categories.isLoading ? (
        <Loading />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {categories.data?.map((c) => (
            <CategoryTile key={c.id} category={c} selected={selected.includes(c.id)} onPress={() => toggle(c.id)} />
          ))}
        </View>
      )}

      <TextField label="Conte sobre o seu trabalho" placeholder="Há quanto tempo trabalha, o que mais faz, se dá garantia…" multiline value={description} onChangeText={setDescription} maxLength={600} />

      <SectionHeader title="Onde você atende" />
      <Button
        label={coords ? 'Localização atual definida' : base ? `Base: ${addresses.data?.[0]?.neighborhood}` : 'Usar minha localização'}
        icon={MapPin}
        variant="outline"
        compact
        loading={locating}
        onPress={locate}
      />
      <TextField label="Cidade" placeholder="São Paulo" value={cityValue} onChangeText={setCity} />
      <AppText variant="h3">Raio de atendimento</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        {RADII.map((r) => (
          <Chip key={r} label={`${r} km`} selected={radiusKm === r} onPress={() => setRadiusKm(r)} />
        ))}
      </View>
      {error && <AppText color={colors.danger}>{error}</AppText>}
    </Screen>
  );
}
