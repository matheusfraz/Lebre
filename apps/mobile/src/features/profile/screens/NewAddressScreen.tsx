import * as Location from 'expo-location';
import { router } from 'expo-router';
import { Check, LocateFixed } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Chip, Header, Screen, SectionHeader, TextField } from '@/components';
import { env } from '@/lib/env';
import { colors, spacing } from '@/theme';
import { useAddresses, useCreateAddress } from '../api';

const LABELS = ['Casa', 'Trabalho', 'Outro'];

export function NewAddressScreen() {
  const addresses = useAddresses();
  const create = useCreateAddress();
  const [label, setLabel] = useState('Casa');
  const [text, setText] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string>();

  async function useMyLocation() {
    setLocating(true);
    setError(undefined);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Sem permissão de localização. Digite o endereço.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      const [place] = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
      if (place) {
        setText([place.street, place.streetNumber].filter(Boolean).join(', '));
        setNeighborhood(place.district ?? '');
        setCity(place.city ?? place.subregion ?? '');
        setZipCode(place.postalCode ?? '');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLocating(false);
    }
  }

  async function submit() {
    setError(undefined);
    try {
      let point = coords;
      if (!point) {
        const [found] = env.demo
          ? [{ latitude: -23.5617, longitude: -46.6559 }]
          : await Location.geocodeAsync(`${text}, ${neighborhood}, ${city}, Brasil`).catch(() => []);
        if (!found) throw new Error('Não encontramos esse endereço. Confira os dados ou use sua localização.');
        point = { latitude: found.latitude, longitude: found.longitude };
      }
      await create.mutateAsync({ label, text, neighborhood, city, zipCode: zipCode || undefined, ...point });
      router.back();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const valid = text.trim() && neighborhood.trim() && city.trim();

  return (
    <Screen footer={<Button label="Salvar endereço" icon={Check} onPress={submit} disabled={!valid} loading={create.isPending} />}>
      <Header title="Endereço" />
      {!!addresses.data?.length && (
        <AppText color={colors.muted}>Cadastrados: {addresses.data.map((a) => `${a.label} (${a.neighborhood})`).join(', ')}</AppText>
      )}
      <Button label="Usar minha localização" icon={LocateFixed} variant="outline" compact loading={locating} onPress={useMyLocation} />

      <SectionHeader title="Nome" />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {LABELS.map((l) => (
          <Chip key={l} label={l} selected={label === l} onPress={() => setLabel(l)} />
        ))}
      </View>
      <TextField label="Rua e número" placeholder="Rua das Flores, 120" value={text} onChangeText={(v) => { setText(v); setCoords(null); }} />
      <TextField label="Bairro" placeholder="Jardim Paulista" value={neighborhood} onChangeText={setNeighborhood} />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 2 }}>
          <TextField label="Cidade" placeholder="São Paulo" value={city} onChangeText={setCity} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="CEP" placeholder="00000-000" keyboardType="number-pad" value={zipCode} onChangeText={setZipCode} />
        </View>
      </View>
      <AppText variant="small" color={colors.muted}>
        Os profissionais só veem o bairro até você aceitar um orçamento.
      </AppText>
      {error && <AppText color={colors.danger}>{error}</AppText>}
    </Screen>
  );
}
