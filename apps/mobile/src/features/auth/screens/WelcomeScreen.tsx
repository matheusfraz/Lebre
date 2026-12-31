import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowRight, BadgeCheck, MapPin, UserPlus, Zap } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, useWindowDimensions, View } from 'react-native';
import { AppText, Button, GridBackground, Screen } from '@/components';
import { nativeDriver, useReducedMotion } from '@/components/motion';
import { signUpType } from '@/lib/sign-up-type';
import { colors, HERO_RADIUS, pageStyles, radius, spacing } from '@/theme';

const highlights = [
  { icon: MapPin, text: 'Profissionais perto de você' },
  { icon: BadgeCheck, text: 'Documentos verificados' },
  { icon: Zap, text: 'Até 5 orçamentos por pedido' },
];

/** The hare runs in from the side when the app opens. */
function RunningHare({ size }: { size: number }) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return at.setValue(1);
    const run = Animated.spring(at, { toValue: 1, speed: 5, bounciness: 7, delay: 150, useNativeDriver: nativeDriver });
    run.start();
    return () => run.stop();
  }, [at, reduced]);
  return (
    <Animated.View style={{ transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }}>
      <Image source={require('../../../../assets/images/mascot.png')} style={{ width: size, height: size * 0.75 }} contentFit="contain" />
    </Animated.View>
  );
}

export function WelcomeScreen() {
  const { height } = useWindowDimensions();
  const focused = useIsFocused();
  const look = pageStyles.home;
  // Smaller hare on short phones, so the two buttons and the three lines fit without scrolling.
  const hare = Math.min(280, Math.max(190, height * 0.31));
  const hero = (
    <View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: -600, height: 600, backgroundColor: look.color }} />
      <View
        style={{
          overflow: 'hidden',
          alignItems: 'center',
          gap: spacing.lg,
          paddingTop: spacing.xl,
          paddingBottom: spacing.xxl,
          paddingHorizontal: spacing.xl,
          borderBottomLeftRadius: HERO_RADIUS,
          borderBottomRightRadius: HERO_RADIUS,
        }}
      >
        <GridBackground color={look.color} line={look.gridLine} />
        <RunningHare size={hare} />
        <AppText variant="display" center color={look.onColor}>
          Ache quem resolve. Rapidinho.
        </AppText>
      </View>
    </View>
  );
  return (
    <Screen
      hero={hero}
      topColor={look.color}
      footer={
        <View style={{ gap: spacing.md }}>
          <Button
            label="Entrar no Lebre"
            icon={ArrowRight}
            onPress={() => {
              signUpType.clear();
              router.push('/sign-in');
            }}
          />
          <Button label="Cadastrar" icon={UserPlus} variant="outline" onPress={() => router.push('/sign-up')} />
        </View>
      }
    >
      {focused && <StatusBar style={look.statusBar} />}
      <AppText color={colors.muted}>
        Eletricista, encanador, pintor e muito mais. Descreva o serviço e receba orçamentos de quem está por perto.
      </AppText>
      <View style={{ gap: spacing.md }}>
        {highlights.map(({ icon: Icon, text }) => (
          <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: radius.pill,
                backgroundColor: colors.yellow,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon size={19} color={colors.ink} strokeWidth={2.3} />
            </View>
            <AppText variant="label" style={{ flex: 1 }}>
              {text}
            </AppText>
          </View>
        ))}
      </View>
    </Screen>
  );
}
