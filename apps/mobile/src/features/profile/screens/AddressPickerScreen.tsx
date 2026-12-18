import { router } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Badge, Button, EmptyState, Header, Loading, Screen, Sticker } from '@/components';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';
import { AddressIcon } from '../components/AddressIcon';
import { useSelectedAddress } from '../hooks/useSelectedAddress';

/** Opened from the address at the top of the home screen: pick one of the saved addresses or add another. */
export function AddressPickerScreen() {
  const { address: current, addresses, select, isLoading } = useSelectedAddress();

  async function pick(id: string) {
    await select(id);
    goBack();
  }

  return (
    <Screen
      footer={
        <Button
          label="Adicionar endereço"
          icon={Plus}
          onPress={() => router.push({ pathname: '/addresses/new', params: { select: '1' } })}
        />
      }
    >
      <Header title="Onde é o serviço?" />
      {isLoading ? (
        <Loading />
      ) : !addresses.data?.length ? (
        <EmptyState
          title="Nenhum endereço salvo"
          message="Adicione o endereço onde o serviço vai ser feito. Você pode salvar vários e trocar quando quiser."
        />
      ) : (
        addresses.data.map((a) => {
          const selected = a.id === current?.id;
          return (
            <Pressable key={a.id} onPress={() => pick(a.id)} accessibilityRole="radio" accessibilityState={{ checked: selected }}>
              <Sticker
                color={selected ? colors.yellowSoft : colors.white}
                contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}
              >
                <AddressIcon label={a.label} selected={selected} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="h3" numberOfLines={1}>
                    {a.text}
                  </AppText>
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    {[a.complement, a.neighborhood, a.city].filter(Boolean).join(', ')}
                  </AppText>
                  {a.label && <Badge label={a.label} color={colors.lavender} />}
                </View>
                {selected && <Check size={24} color={colors.ink} strokeWidth={3} />}
              </Sticker>
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}
