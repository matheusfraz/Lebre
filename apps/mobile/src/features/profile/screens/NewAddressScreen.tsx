import type { CepAddress } from '@lebre/shared';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, LocateFixed, MapPin, Pencil, Search } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, type TextInput, View } from 'react-native';
import { AppText, Button, Chip, FittedText, Header, IconButton, Screen, Sticker, TextField } from '@/components';
import { ApiError } from '@/lib/api';
import { env } from '@/lib/env';
import { goBack } from '@/lib/navigation';
import { queryClient } from '@/lib/query';
import { meQueryOptions } from '@/features/auth/session';
import { SignUpSteps } from '@/features/auth/components/SignUpSteps';
import { colors, spacing } from '@/theme';
import { proIntent } from '@/lib/pro-intent';
import { findCepByStreet, lookupCep, useCreateAddress } from '../api';
import { geocodeAddress } from '../geocode';
import { useSelectedAddress } from '../hooks/useSelectedAddress';

/** Optional classification: the address itself is named by its street and number. */
const LABELS = ['Casa', 'Trabalho'];
const CORREIOS_SEARCH = 'https://buscacepinter.correios.com.br/app/endereco/index.php';
const NO_NUMBER = 'S/N';

/** "36700526" → "36700-526", as it is typed. */
const maskCep = (digits: string) => (digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits);

/** Android names the state ("Minas Gerais"), iOS gives its letters ("MG"). */
const STATES: Record<string, string> = {
  acre: 'AC',
  alagoas: 'AL',
  amapa: 'AP',
  amazonas: 'AM',
  bahia: 'BA',
  ceara: 'CE',
  'distrito federal': 'DF',
  'espirito santo': 'ES',
  goias: 'GO',
  maranhao: 'MA',
  'mato grosso': 'MT',
  'mato grosso do sul': 'MS',
  'minas gerais': 'MG',
  para: 'PA',
  paraiba: 'PB',
  parana: 'PR',
  pernambuco: 'PE',
  piaui: 'PI',
  'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN',
  'rio grande do sul': 'RS',
  rondonia: 'RO',
  roraima: 'RR',
  'santa catarina': 'SC',
  'sao paulo': 'SP',
  sergipe: 'SE',
  tocantins: 'TO',
};
const stateLetters = (region?: string | null) => {
  const name = (region ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^(state of|estado de|estado do)\s+/, '')
    .trim();
  return /^[a-z]{2}$/.test(name) ? name.toUpperCase() : STATES[name];
};

/** A CEP ending in 000 is usually the one for the whole city, which the phone gives when it does not know the street's. */
const isCityCep = (digits: string) => digits.length !== 8 || digits.endsWith('000');

/**
 * New address, as in delivery apps: the CEP fills street, neighborhood and city, and the user only
 * types the number and the complement. A CEP for a whole city also asks for the street and neighborhood.
 */
export function NewAddressScreen() {
  // Opened from the address picker of the home screen: back to home once saved.
  // `signup`: the last step of a new account's sign-up; once saved the app opens (`pro` keeps that intent).
  const { select: fromPicker, signup, pro } = useLocalSearchParams<{ select?: string; signup?: string; pro?: string }>();
  const create = useCreateAddress();
  const { select } = useSelectedAddress();
  const numberRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [cep, setCep] = useState('');
  const [found, setFound] = useState<CepAddress | null>(null);
  const [searching, setSearching] = useState(false);
  const [cepError, setCepError] = useState<string>();
  const [street, setStreet] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [label, setLabel] = useState<string | null>(null);
  // Set by "Usar minha localização": the exact point, so no geocoding is needed.
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string>();

  async function search(digits: string) {
    setSearching(true);
    setCepError(undefined);
    try {
      const result = await lookupCep(digits);
      if (!result) return setCepError('CEP não encontrado. Confira os números.');
      setFound(result);
      setStreet('');
      setNeighborhood('');
      // Street and neighborhood come filled: the number is the next thing to type.
      if (result.street) setTimeout(() => numberRef.current?.focus(), 100);
    } catch {
      setCepError('Não foi possível buscar o CEP agora. Tente de novo.');
    } finally {
      setSearching(false);
    }
  }

  function changeCep(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 8);
    setCep(digits);
    setCepError(undefined);
    setCoords(null);
    if (digits.length === 8) void search(digits);
  }

  function changeAddress() {
    setFound(null);
    setCep('');
    setCoords(null);
    setError(undefined);
  }

  async function fillFromLocation() {
    setLocating(true);
    setCepError(undefined);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== Location.PermissionStatus.GRANTED) throw new Error('Sem permissão de localização. Digite o CEP.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const [place] = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
      const digits = place?.postalCode?.replace(/\D/g, '') ?? '';
      const state = stateLetters(place?.region);
      const city = place?.city ?? place?.subregion;
      // The phone often knows only the city's CEP: the street's own CEP is looked up by its name.
      let result: CepAddress | null = null;
      if (isCityCep(digits) && place?.street && city && state) {
        result = await findCepByStreet({ state, city, street: place.street, number: place.streetNumber ?? undefined }).catch(() => null);
      }
      if (!result && digits.length === 8) result = await lookupCep(digits).catch(() => null);
      // A CEP ViaCEP does not know (an old or made-up city CEP) is not offered: the user types theirs.
      if (!result) throw new Error('Não achamos o CEP da sua rua. Digite o CEP.');
      setCep(result.zipCode.replace(/\D/g, ''));
      if (place?.streetNumber) setNumber(place.streetNumber);
      setFound(result);
      // A town with a single CEP has no street in it: the phone's street comes typed, to be checked.
      setStreet(result.street ? '' : (place?.street ?? ''));
      setNeighborhood('');
      setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      if (result.street) setTimeout(() => numberRef.current?.focus(), 100);
    } catch (e) {
      setCepError((e as Error).message);
    } finally {
      setLocating(false);
    }
  }

  const finalStreet = found?.street ?? street.trim();
  const finalNeighborhood = found?.neighborhood ?? neighborhood.trim();
  const valid = !!found && !!number.trim() && finalStreet.length >= 2 && finalNeighborhood.length >= 2;

  async function submit() {
    if (!found) return;
    setError(undefined);
    try {
      // The exact point is a nicety: when the phone cannot find the address (common on Android), the API
      // saves it at the center of the CEP's city, since professionals serve a whole city.
      const point =
        coords ??
        (env.demo
          ? { latitude: -21.5297, longitude: -42.6432 }
          : await geocodeAddress({
              street: finalStreet,
              number: number === NO_NUMBER ? undefined : number.trim(),
              neighborhood: finalNeighborhood,
              city: found.city,
              state: found.state,
            }));
      const created = await create.mutateAsync({
        zipCode: found.zipCode,
        number: number.trim(),
        complement: complement.trim() || undefined,
        // Sent only for a CEP that covers the whole city; otherwise the API takes them from the CEP.
        street: found.street ? undefined : finalStreet,
        neighborhood: found.neighborhood ? undefined : finalNeighborhood,
        label: label ?? undefined,
        ...(point ?? {}),
      });
      // A new address becomes the one in use, as in delivery apps.
      await select(created.id);
      if (signup) {
        // Waits for `me.onboarded`, so the app screens are open when the index route sends us in.
        const fresh = await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
        // Everyone is a client; the sign-up ends asking (optionally) whether they also offer services.
        // Who came from "Quero trabalhar no Lebre" goes straight to the professional profile.
        if (pro || proIntent.has()) router.replace('/pro/become');
        else if (!fresh?.professional) router.replace('/offer-services');
        else router.replace('/');
      } else if (fromPicker) router.dismissTo('/home');
      else goBack();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 400 && /area/i.test(e.message)
          ? `O Lebre ainda não atende esse endereço. Por enquanto estamos em Leopoldina e Juiz de Fora.`
          : (e as Error).message,
      );
    }
  }

  return (
    <Screen
      footer={
        found ? <Button label="Salvar endereço" icon={Check} onPress={submit} disabled={!valid} loading={create.isPending} /> : undefined
      }
    >
      {signup ? (
        <>
          <Header />
          <SignUpSteps current={3} />
          <AppText variant="h1">Onde você está?</AppText>
          <AppText color={colors.muted}>
            Mostramos os profissionais que atendem perto desse endereço. O endereço completo só aparece para quem você contratar.
          </AppText>
        </>
      ) : (
        <Header title="Novo endereço" />
      )}

      {!found ? (
        <>
          <TextField
            label="CEP"
            placeholder="00000-000"
            icon={Search}
            keyboardType="number-pad"
            autoFocus
            maxLength={9}
            value={maskCep(cep)}
            onChangeText={changeCep}
            error={cepError}
            hint="Rua, bairro e cidade são preenchidos pelo CEP."
            right={searching ? <ActivityIndicator color={colors.ink} /> : undefined}
          />
          <Pressable
            onPress={() => Linking.openURL(CORREIOS_SEARCH)}
            accessibilityRole="link"
            hitSlop={8}
            style={{ alignSelf: 'flex-start' }}
          >
            <FittedText variant="small" color={colors.purple} style={{ fontWeight: '700', textDecorationLine: 'underline' }}>
              Não sei meu CEP
            </FittedText>
          </Pressable>
          <Button
            label="Usar minha localização"
            icon={LocateFixed}
            variant="outline"
            compact
            loading={locating}
            onPress={fillFromLocation}
          />
        </>
      ) : (
        <>
          <Sticker
            color={colors.yellowSoft}
            contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}
          >
            <MapPin size={24} color={colors.ink} strokeWidth={2.5} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="h3">{found.street ?? 'CEP geral da cidade'}</AppText>
              <AppText variant="small" color={colors.muted}>
                {[found.neighborhood, `${found.city} - ${found.state}`].filter(Boolean).join(', ')}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                CEP {found.zipCode}
              </AppText>
            </View>
            <IconButton icon={Pencil} label="Trocar CEP" onPress={changeAddress} />
          </Sticker>

          {!found.street && <TextField label="Rua" placeholder="Rua das Flores" value={street} onChangeText={setStreet} maxLength={120} />}
          {!found.neighborhood && (
            <TextField label="Bairro" placeholder="Centro" value={neighborhood} onChangeText={setNeighborhood} maxLength={80} />
          )}

          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <TextField
                ref={numberRef}
                label="Número"
                placeholder="120"
                keyboardType="number-pad"
                maxLength={10}
                value={number}
                editable={number !== NO_NUMBER}
                onChangeText={(v) => {
                  setNumber(v);
                  setCoords(null);
                }}
              />
            </View>
            <View style={{ flex: 2 }}>
              <TextField
                label="Complemento"
                placeholder="Apto, bloco, casa 2"
                value={complement}
                onChangeText={setComplement}
                maxLength={60}
              />
            </View>
          </View>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Sem número" selected={number === NO_NUMBER} onPress={() => setNumber(number === NO_NUMBER ? '' : NO_NUMBER)} />
          </View>

          <AppText variant="h3">Classificar como (opcional)</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {LABELS.map((l) => (
              <Chip key={l} label={l} selected={label === l} onPress={() => setLabel(label === l ? null : l)} />
            ))}
          </View>
          <AppText variant="small" color={colors.muted}>
            Os profissionais só veem o bairro até você aceitar um orçamento.
          </AppText>
          {error && <AppText color={colors.danger}>{error}</AppText>}
        </>
      )}
    </Screen>
  );
}
