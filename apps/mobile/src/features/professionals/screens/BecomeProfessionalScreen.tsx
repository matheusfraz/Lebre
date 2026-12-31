import { FREE_UNTIL_LABEL, MAX_CATEGORIES_PER_PROFESSIONAL, SUBSCRIPTION_PRICE_STANDARD, type City } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppText, Button, Header, Loading, Screen, SectionHeader, Sticker, TextField } from '@/components';
import { SignUpSteps } from '@/features/auth/components/SignUpSteps';
import { CategoryTile, TileGrid } from '@/features/orders/components/CategoryTile';
import { useCategories } from '@/features/orders/api';
import { useAddresses } from '@/features/profile/api';
import { colors, spacing } from '@/theme';
import { signUpType } from '@/lib/sign-up-type';
import { useBecomeProfessional } from '../api';
import { CityPicker } from '../components/CityPicker';

/** The professional profile: last step of the sign-up of who chose it (`?signup=1`), or later, from the profile. */
export function BecomeProfessionalScreen() {
  const { signup } = useLocalSearchParams<{ signup?: string }>();
  const categories = useCategories();
  const addresses = useAddresses();
  const create = useBecomeProfessional();
  const [selected, setSelected] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [city, setCity] = useState<City>();
  const [error, setError] = useState<string>();
  // Reached the professional profile: the choice made in "Cadastrar" is done.
  useEffect(() => signUpType.clear(), []);

  // Starts on the city of the default address: most people just confirm it. "Trocar" searches another one.
  const home = addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0];
  const cityValue: City | undefined =
    city ?? (home?.cityId && home.state ? { id: home.cityId, name: home.city, state: home.state } : undefined);

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_CATEGORIES_PER_PROFESSIONAL ? s : [...s, id]));
  }

  async function submit() {
    if (!cityValue) return setError('Escolha a cidade onde você atende.');
    setError(undefined);
    try {
      await create.mutateAsync({ description: description || undefined, cityId: cityValue.id, categoryIds: selected });
      // Next, the free access they got, then the identity verification.
      router.replace('/pro/free');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen
      footer={
        <Button
          label="Continuar como profissional"
          icon={Check}
          onPress={submit}
          loading={create.isPending}
          disabled={!selected.length || !cityValue}
        />
      }
    >
      <Header title="Trabalhar no Lebre" />
      {signup && <SignUpSteps current={4} />}
      <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: 4 }}>
        <AppText variant="h3">Grátis até {FREE_UNTIL_LABEL}</AppText>
        <AppText variant="small">Depois, R$ {SUBSCRIPTION_PRICE_STANDARD}/mês. Sem comissão: o cliente paga direto para você.</AppText>
      </Sticker>

      <SectionHeader title="O que você faz?" />
      <AppText variant="small" color={colors.muted}>
        Até {MAX_CATEGORIES_PER_PROFESSIONAL} categorias ({selected.length} de {MAX_CATEGORIES_PER_PROFESSIONAL}).
      </AppText>
      {categories.isLoading ? (
        <Loading />
      ) : (
        <TileGrid>
          {categories.data?.map((c) => (
            <CategoryTile key={c.id} category={c} selected={selected.includes(c.id)} onPress={() => toggle(c.id)} />
          ))}
        </TileGrid>
      )}

      <TextField
        label="Conte sobre o seu trabalho"
        placeholder="Há quanto tempo trabalha, o que mais faz, se dá garantia…"
        multiline
        value={description}
        onChangeText={setDescription}
        maxLength={600}
      />

      <SectionHeader title="Em qual cidade você atende?" />
      <AppText variant="small" color={colors.muted}>
        Você aparece para os clientes dessa cidade e recebe os pedidos feitos nela. Ela fica no seu perfil como "Atende em", e não muda o
        seu endereço.
      </AppText>
      {addresses.isLoading ? <Loading /> : <CityPicker value={cityValue} onChange={setCity} />}
      {error && <AppText color={colors.danger}>{error}</AppText>}
    </Screen>
  );
}
