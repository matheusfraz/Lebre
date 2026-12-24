import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ArrowRight, BadgeCheck, MapPin, Zap } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, Button, Screen, Sticker } from '@/components';
import { proIntent } from '@/lib/pro-intent';
import { colors, radius, spacing } from '@/theme';

const highlights = [
  { icon: MapPin, text: 'Profissionais perto de você' },
  { icon: BadgeCheck, text: 'Documentos verificados' },
  { icon: Zap, text: 'Até 5 orçamentos por pedido' },
];

export function WelcomeScreen() {
  return (
    <Screen
      edges={['top']}
      footer={
        <View style={{ gap: spacing.md }}>
          <Button
            label="Começar"
            icon={ArrowRight}
            onPress={() => {
              proIntent.clear();
              router.push('/sign-in');
            }}
          />
          <Button
            label="Quero trabalhar no Lebre"
            variant="ghost"
            onPress={() => {
              proIntent.set();
              router.push({ pathname: '/sign-in', params: { pro: '1' } });
            }}
          />
        </View>
      }
    >
      <View style={{ alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl }}>
        <Badge label="Rápido como uma lebre" uppercase />
        <Sticker color={colors.purple} rounded={radius.xl} contentStyle={{ padding: spacing.xl, alignItems: 'center', width: 300 }}>
          <Image source={require('../../../../assets/images/mascot.png')} style={{ width: 230, height: 172 }} contentFit="contain" />
        </Sticker>
        <AppText variant="display" center>
          Ache quem resolve.{'\n'}
          <AppText variant="display" color={colors.purple}>
            Rapidinho.
          </AppText>
        </AppText>
        <AppText color={colors.muted} center style={{ alignSelf: 'center', maxWidth: 320 }}>
          Eletricista, encanador, pintor e muito mais. Descreva o serviço e receba orçamentos de quem está por perto.
        </AppText>
      </View>
      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        {highlights.map(({ icon: Icon, text }) => (
          <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                borderWidth: 2,
                borderColor: colors.ink,
                backgroundColor: colors.yellow,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon size={18} color={colors.ink} strokeWidth={2.5} />
            </View>
            <AppText style={{ fontWeight: '700', flex: 1 }}>{text}</AppText>
          </View>
        ))}
      </View>
    </Screen>
  );
}
