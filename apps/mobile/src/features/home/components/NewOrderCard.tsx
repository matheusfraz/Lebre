import { MAX_QUOTES_PER_ORDER } from '@lebre/shared';
import { router } from 'expo-router';
import { ChevronRight, Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Sticker, Tappable } from '@/components';
import { colors, radius, spacing } from '@/theme';

/** The main action of the app: describe the service, pick the category, get quotes. */
export function NewOrderCard() {
  return (
    <Tappable
      onPress={() => router.push('/orders/new')}
      accessibilityRole="button"
      accessibilityLabel="Fazer um pedido e receber orçamentos"
    >
      <Sticker
        outlined
        color={colors.yellow}
        contentStyle={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.lg,
          paddingHorizontal: spacing.lg,
        }}
      >
        <View
          style={{
            width: 50,
            height: 50,
            borderRadius: radius.md,
            backgroundColor: colors.ink,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Plus size={28} color={colors.yellow} strokeWidth={3} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="h2">Fazer um pedido</AppText>
          <AppText variant="small">Receba até {MAX_QUOTES_PER_ORDER} orçamentos</AppText>
        </View>
        <ChevronRight size={24} color={colors.ink} strokeWidth={2.75} />
      </Sticker>
    </Tappable>
  );
}
