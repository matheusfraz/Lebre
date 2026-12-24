import { Image } from 'expo-image';
import { View } from 'react-native';
import { AppText, Badge, Sticker } from '@/components';
import { colors, radius, spacing } from '@/theme';
import { lastFreeDay, shortDate } from '../dates';

/** Purple card on top of the payment screen: free until when, and the price after. `nextCharge`: days already paid. */
export function FreePeriodHero({
  trialEndsAt,
  price,
  free,
  nextCharge = null,
}: {
  trialEndsAt: string;
  price: number | null;
  free: boolean;
  nextCharge?: string | null;
}) {
  return (
    <Sticker
      color={colors.purple}
      rounded={radius.xl}
      contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg }}
    >
      <Image source={require('../../../../assets/images/mascot.png')} style={{ width: 92, height: 69 }} contentFit="contain" />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Badge label={free || nextCharge ? 'Nada é cobrado hoje' : 'Assinatura mensal'} color={colors.category.mint} />
        <AppText variant="h2" color={colors.white}>
          {free ? `Grátis até ${lastFreeDay(trialEndsAt)}` : `R$ ${price ?? '–'} por mês`}
        </AppText>
        <AppText variant="small" color={colors.purpleSoft}>
          {free
            ? `Depois, R$ ${price ?? '–'}/mês. Sem comissão nos seus serviços.`
            : nextCharge
              ? `Os dias já pagos continuam valendo. A próxima cobrança é em ${shortDate(nextCharge)}.`
              : 'Sem comissão: o cliente paga direto para você.'}
        </AppText>
      </View>
    </Sticker>
  );
}
