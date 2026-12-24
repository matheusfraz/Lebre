import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Zap } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, FittedText, Sticker } from '@/components';
import { colors, radius, spacing } from '@/theme';

/** Opens the order form already marked as urgent. */
export function UrgentOrderCard() {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/orders/new', params: { urgent: '1' } })}
      accessibilityRole="button"
      accessibilityLabel="Precisa pra já? Fazer pedido urgente"
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <Sticker shadow={false} color={colors.category.coral} contentStyle={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, padding: spacing.lg, gap: spacing.sm }}>
          <AppText variant="h2">Precisa pra já?</AppText>
          <AppText variant="small">Quem está perto é avisado primeiro.</AppText>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              alignSelf: 'flex-start',
              gap: 6,
              marginTop: 2,
              paddingHorizontal: spacing.md,
              paddingVertical: 6,
              borderRadius: radius.pill,
              backgroundColor: colors.ink,
            }}
          >
            <Zap size={14} color={colors.yellow} fill={colors.yellow} />
            <FittedText variant="label" color={colors.white} style={{ fontSize: 14, lineHeight: 19 }}>
              Pedido urgente
            </FittedText>
          </View>
        </View>
        {/* Cut by the bottom edge of the card, as the hares at the top of the pages. */}
        <View style={{ width: 128 }}>
          <Image
            source={require('../../../../assets/images/hare-urgent.png')}
            style={{ position: 'absolute', top: spacing.sm, right: 0, width: 140, height: 140 }}
            contentFit="contain"
          />
        </View>
      </Sticker>
    </Pressable>
  );
}
