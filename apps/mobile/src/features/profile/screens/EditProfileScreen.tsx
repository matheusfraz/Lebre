import { router } from 'expo-router';
import { normalizePhoneBR } from '@lebre/shared';
import { Check, ChevronRight, LocateFixed, Phone, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Button, Chip, Header, IconButton, Loading, Screen, SectionHeader, Sticker, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { useMyProfessional, useUpdateProfessional, type MyProfessional, type ProfessionalChanges } from '@/features/professionals/api';
import { CategoryIcons } from '@/features/professionals/components/CategoryIcons';
import { useLocate } from '@/features/professionals/hooks/useLocate';
import { ApiError } from '@/lib/api';
import { isMobilePhoneBR, maskPhoneBR } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useAddresses, useDeleteAddress, useUpdateMe } from '../api';
import { AddressIcon } from '../components/AddressIcon';

const RADII = [5, 10, 15, 25];

/** Name and phone, and for professionals what they do, the "Sobre" text and where they work. Client addresses change right away. */
export function EditProfileScreen() {
  const { me } = useSession();
  const myPro = useMyProfessional(!!me?.professional);
  if (me?.professional && myPro.isLoading) {
    return (
      <Screen>
        <Header title="Editar perfil" />
        <Loading />
      </Screen>
    );
  }
  return <Form pro={me?.professional ? (myPro.data ?? null) : null} />;
}

function Form({ pro }: { pro: MyProfessional | null }) {
  const { me } = useSession();
  const addresses = useAddresses();
  const updateMe = useUpdateMe();
  const updatePro = useUpdateProfessional();
  const deleteAddress = useDeleteAddress();
  const { locating, locate } = useLocate();

  const [name, setName] = useState(me?.name ?? '');
  const [phone, setPhone] = useState(maskPhoneBR(me?.phone ?? ''));
  const phoneChanged = normalizePhoneBR(phone) !== me?.phone;
  const [description, setDescription] = useState(pro?.description ?? '');
  const [city, setCity] = useState(pro?.city ?? '');
  const [radiusKm, setRadiusKm] = useState(pro?.radiusKm ?? 15);
  // Where the professional works from: kept as is unless they pick another point.
  const [base, setBase] = useState<{ latitude: number; longitude: number; label: string } | null>(null);
  const [error, setError] = useState<string>();
  const saving = updateMe.isPending || updatePro.isPending;

  async function pickCurrentLocation() {
    try {
      const place = await locate();
      setBase({ latitude: place.latitude, longitude: place.longitude, label: 'Localização atual' });
      if (place.city) setCity(place.city);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function save() {
    setError(undefined);
    const trimmedName = name.trim();
    if (trimmedName.length < 2) return setError('Informe o seu nome.');
    if (!isMobilePhoneBR(phone)) return setError('Informe um celular com DDD.');
    if (pro && city.trim().length < 2) return setError('Informe a cidade onde você atende.');
    try {
      const changes = { ...(trimmedName !== (me?.name ?? '') ? { name: trimmedName } : {}), ...(phoneChanged ? { phone: normalizePhoneBR(phone) } : {}) };
      if (Object.keys(changes).length) await updateMe.mutateAsync(changes);
      if (pro) {
        const changes: ProfessionalChanges = {};
        if (description.trim() !== (pro.description ?? '')) changes.description = description.trim();
        if (city.trim() !== pro.city) changes.city = city.trim();
        if (radiusKm !== pro.radiusKm) changes.radiusKm = radiusKm;
        if (base) Object.assign(changes, { baseLatitude: base.latitude, baseLongitude: base.longitude });
        if (Object.keys(changes).length) await updatePro.mutateAsync(changes);
      }
      router.back();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 && base ? 'Esse ponto fica fora das cidades atendidas pelo Lebre.' : (e as Error).message);
    }
  }

  function confirmDelete(id: string, label: string) {
    Alert.alert(`Apagar o endereço "${label}"?`, 'Você pode cadastrá-lo de novo depois.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () =>
          deleteAddress.mutate(id, {
            onError: (e) =>
              Alert.alert(
                'Não foi possível apagar',
                e instanceof ApiError && e.status === 409 ? 'Esse endereço está em um pedido seu, por isso ele fica guardado.' : 'Tente de novo em instantes.',
              ),
          }),
      },
    ]);
  }

  const categories = pro?.categories.map((c) => c.category) ?? [];

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.sm }}>
          {error && (
            <AppText variant="small" color={colors.danger} center>
              {error}
            </AppText>
          )}
          <Button label="Salvar" icon={Check} onPress={save} loading={saving} />
        </View>
      }
    >
      <Header title="Editar perfil" />

      <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} />
      <TextField
        label="Celular"
        icon={Phone}
        placeholder="(32) 99876-5432"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={phone}
        onChangeText={(t) => setPhone(maskPhoneBR(t))}
        hint={
          me?.phoneVerifiedAt && phoneChanged
            ? 'O número novo precisa ser confirmado por SMS de novo, em Perfil > Confirmar celular.'
            : 'Só aparece para o outro lado depois que um serviço é fechado.'
        }
      />

      {pro && (
        <>
          <SectionHeader title="Profissões" />
          <Pressable onPress={() => router.push('/pro/categories')} accessibilityRole="button" accessibilityLabel="Mudar profissões">
            <Sticker contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
              <View style={{ flex: 1, gap: spacing.sm }}>
                {categories.length ? <CategoryIcons categories={categories} size={36} /> : <AppText color={colors.muted}>Escolha os serviços que você faz</AppText>}
              </View>
              <ChevronRight size={22} color={colors.ink} />
            </Sticker>
          </Pressable>

          <TextField
            label="Sobre"
            placeholder="Há quanto tempo trabalha, o que mais faz, se dá garantia…"
            multiline
            value={description}
            onChangeText={setDescription}
            maxLength={600}
          />

          <SectionHeader title="Onde você atende" />
          <AppText variant="small" color={colors.muted}>
            {base ? `Novo ponto de partida: ${base.label}.` : 'Os pedidos chegam a partir do seu ponto de partida, dentro do raio escolhido.'}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Button label="Usar minha localização" icon={LocateFixed} variant="outline" compact loading={locating} onPress={pickCurrentLocation} />
            {addresses.data?.map((a) => (
              <Chip
                key={a.id}
                label={a.text}
                selected={base?.latitude === a.latitude && base?.longitude === a.longitude}
                onPress={() => {
                  setBase({ latitude: a.latitude, longitude: a.longitude, label: a.text });
                  setCity(a.city);
                }}
              />
            ))}
          </View>
          <TextField label="Cidade" placeholder="Leopoldina" value={city} onChangeText={setCity} maxLength={80} />
          <AppText variant="h3">Raio de atendimento</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            {RADII.map((r) => (
              <Chip key={r} label={`${r} km`} selected={radiusKm === r} onPress={() => setRadiusKm(r)} />
            ))}
          </View>
        </>
      )}

      <SectionHeader title="Seus endereços" />
      <AppText variant="small" color={colors.muted}>
        Usados nos seus pedidos como cliente. Mudanças aqui valem na hora.
      </AppText>
      {addresses.data?.map((a) => (
        <Sticker key={a.id} contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
          <AddressIcon label={a.label} />
          <View style={{ flex: 1 }}>
            <AppText variant="h3" numberOfLines={1}>
              {a.text}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {a.label ? `${a.label} · ` : ''}
              {[a.complement, a.neighborhood, a.city].filter(Boolean).join(', ')}
            </AppText>
          </View>
          <IconButton icon={Trash2} label={`Apagar ${a.text}`} onPress={() => confirmDelete(a.id, a.text)} />
        </Sticker>
      ))}
      <Button label="Adicionar endereço" icon={Plus} variant="outline" compact onPress={() => router.push('/addresses/new')} />
    </Screen>
  );
}
