import { router } from 'expo-router';
import { normalizePhoneBR, PHONE_SMS_VERIFICATION, type City } from '@lebre/shared';
import { Check, ChevronRight, Phone, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Badge, Button, Header, IconButton, Loading, Screen, SectionHeader, Sticker, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { useMyProfessional, useUpdateProfessional, type MyProfessional, type ProfessionalChanges } from '@/features/professionals/api';
import { CategoryIcons } from '@/features/professionals/components/CategoryIcons';
import { CityPicker } from '@/features/professionals/components/CityPicker';
import { ApiError } from '@/lib/api';
import { isMobilePhoneBR, maskPhoneBR } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useAddresses, useDeleteAddress, useSetDefaultAddress, useUpdateMe } from '../api';
import { AddressIcon } from '../components/AddressIcon';

/** Name and phone, and for professionals what they do, the "Sobre" text and the city they serve. Addresses change right away. */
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
  const setDefault = useSetDefaultAddress();

  // Same rule as the API: the name of a verified professional is the one on the document.
  const nameLocked = !!me?.professional?.verifiedAt;
  const [name, setName] = useState(me?.name ?? '');
  const [phone, setPhone] = useState(maskPhoneBR(me?.phone ?? ''));
  const phoneChanged = normalizePhoneBR(phone) !== me?.phone;
  const [description, setDescription] = useState(pro?.description ?? '');
  // The one city the professional serves. Not tied to the addresses below: changing one never changes the other.
  const [city, setCity] = useState<City | undefined>(pro ? { id: pro.cityId, name: pro.city, state: pro.state } : undefined);
  const [error, setError] = useState<string>();
  const saving = updateMe.isPending || updatePro.isPending;

  async function save() {
    setError(undefined);
    const trimmedName = name.trim();
    if (trimmedName.length < 2) return setError('Informe o seu nome.');
    if (!isMobilePhoneBR(phone)) return setError('Informe um celular com DDD.');
    if (pro && !city) return setError('Escolha a cidade onde você atende.');
    try {
      const changes = {
        ...(trimmedName !== (me?.name ?? '') ? { name: trimmedName } : {}),
        ...(phoneChanged ? { phone: normalizePhoneBR(phone) } : {}),
      };
      if (Object.keys(changes).length) await updateMe.mutateAsync(changes);
      if (pro) {
        const changes: ProfessionalChanges = {};
        if (description.trim() !== (pro.description ?? '')) changes.description = description.trim();
        if (city && city.id !== pro.cityId) changes.cityId = city.id;
        if (Object.keys(changes).length) await updatePro.mutateAsync(changes);
      }
      router.back();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function confirmDefault(id: string, label: string) {
    Alert.alert(
      `Usar "${label}" como endereço principal?`,
      'A cidade dele aparece no seu perfil. Os pedidos continuam usando o endereço que você escolher em cada um.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Usar como principal',
          onPress: () => setDefault.mutate(id, { onError: () => Alert.alert('Não foi possível trocar', 'Tente de novo em instantes.') }),
        },
      ],
    );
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
                e instanceof ApiError && e.status === 409
                  ? 'Esse endereço está em um pedido seu, por isso ele fica guardado.'
                  : 'Tente de novo em instantes.',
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

      <TextField
        label="Nome"
        value={name}
        onChangeText={setName}
        maxLength={80}
        editable={!nameLocked}
        hint={nameLocked ? 'Conferido com o seu documento. Para corrigir, fale com o suporte.' : undefined}
      />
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
          PHONE_SMS_VERIFICATION && me?.phoneVerifiedAt && phoneChanged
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
                {categories.length ? (
                  <CategoryIcons categories={categories} size={36} />
                ) : (
                  <AppText color={colors.muted}>Escolha os serviços que você faz</AppText>
                )}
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

          <SectionHeader title="Cidade onde você atende" />
          <AppText variant="small" color={colors.muted}>
            Você aparece para os clientes dessa cidade e recebe os pedidos feitos nela.
          </AppText>
          <CityPicker value={city} onChange={setCity} />
        </>
      )}

      <SectionHeader title="Seus endereços" />
      <AppText variant="small" color={colors.muted}>
        A cidade do endereço principal aparece no seu perfil. Toque em outro endereço para torná-lo o principal. Mudanças aqui valem na
        hora.
      </AppText>
      {addresses.data?.map((a) => (
        <Pressable
          key={a.id}
          disabled={a.isDefault}
          onPress={() => confirmDefault(a.id, a.text)}
          accessibilityRole="button"
          accessibilityLabel={a.isDefault ? `${a.text}, endereço principal` : `Tornar ${a.text} o endereço principal`}
        >
          <Sticker
            color={a.isDefault ? colors.yellowSoft : colors.white}
            contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}
          >
            <AddressIcon label={a.label} selected={a.isDefault} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="h3" numberOfLines={1}>
                {a.text}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {a.label ? `${a.label} · ` : ''}
                {[a.complement, a.neighborhood, a.city].filter(Boolean).join(', ')}
              </AppText>
              {a.isDefault && <Badge label="Principal" color={colors.yellow} />}
            </View>
            <IconButton icon={Trash2} label={`Apagar ${a.text}`} onPress={() => confirmDelete(a.id, a.text)} />
          </Sticker>
        </Pressable>
      ))}
      <Button label="Adicionar endereço" icon={Plus} variant="outline" compact onPress={() => router.push('/addresses/new')} />
    </Screen>
  );
}
