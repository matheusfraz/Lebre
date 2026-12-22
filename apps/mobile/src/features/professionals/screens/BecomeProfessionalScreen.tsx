import { FREE_UNTIL_LABEL, MAX_CATEGORIES_PER_PROFESSIONAL, SUBSCRIPTION_PRICE_STANDARD } from '@lebre/shared';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Header, Loading, Screen, SectionHeader, Sticker, TextField } from '@/components';
import { CategoryTile } from '@/features/orders/components/CategoryTile';
import { useCategories } from '@/features/orders/api';
import { useAddresses } from '@/features/profile/api';
import { colors, spacing } from '@/theme';
import { proIntent } from '@/lib/pro-intent';
import { useBecomeProfessional } from '../api';
import { CityChips } from '../components/CityChips';
import { servedCityOf } from '../serviceCity';

export function BecomeProfessionalScreen() {
  const categories = useCategories();
  const addresses = useAddresses();
  const create = useBecomeProfessional();
  const [selected, setSelected] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [city, setCity] = useState<string>();
  const [error, setError] = useState<string>();
  // Reached the professional profile: "Quero trabalhar no Lebre" from the welcome screen is done.
  useEffect(() => proIntent.clear(), []);

  // Starts on the city of the default address, when Lebre serves it; one tap picks the other.
  const home = addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0];
  const cityValue = city ?? servedCityOf(home?.city);

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_CATEGORIES_PER_PROFESSIONAL ? s : [...s, id]));
  }

  async function submit() {
    if (!cityValue) return setError('Escolha a cidade onde você atende.');
    setError(undefined);
    try {
      await create.mutateAsync({ description: description || undefined, city: cityValue, categoryIds: selected });
      // Next, the identity verification (CPF, document, selfie). The card only comes after the approval:
      // nobody registers a card to be refused, and during the free period it is not charged anyway.
      router.replace('/pro/verification?from=signup');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen
      footer={
        <Button
          label="Criar meu perfil"
          icon={Check}
          onPress={submit}
          loading={create.isPending}
          disabled={!selected.length || !cityValue}
        />
      }
    >
      <Header title="Trabalhar no Lebre" />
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
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {categories.data?.map((c) => (
            <CategoryTile key={c.id} category={c} selected={selected.includes(c.id)} onPress={() => toggle(c.id)} />
          ))}
        </View>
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
        Você aparece para os clientes dessa cidade e recebe os pedidos feitos nela.
      </AppText>
      <CityChips value={cityValue} onChange={setCity} />
      {error && <AppText color={colors.danger}>{error}</AppText>}
    </Screen>
  );
}
