import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Zap } from 'lucide-react-native';
import { useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { colors, radius, shadowOffset, spacing } from '@/theme';

interface Slide {
  title: string;
  text: string;
  color: string;
  textColor: string;
  image: number;
  /** The urgent order is a slide too, and opens the order form already marked as urgent. */
  onPress?: () => void;
  cta?: string;
}

const SLIDES: Slide[] = [
  {
    title: 'Conte o que precisa',
    text: 'Descreva o serviço e mande para os profissionais da região, ou direto para quem você já conhece.',
    color: colors.purple,
    textColor: colors.white,
    image: require('../../../../assets/images/hare-hello.png'),
  },
  {
    title: 'Receba até 5 orçamentos',
    text: 'Quem está perto responde rápido. Compare preço, nota e quando cada um pode começar.',
    color: colors.yellow,
    textColor: colors.ink,
    image: require('../../../../assets/images/hare-electrician.png'),
  },
  {
    title: 'Combine direto, sem taxa',
    text: 'Você paga o profissional, o Lebre não cobra nada. No fim, um avalia o outro.',
    color: colors.category.mint,
    textColor: colors.ink,
    image: require('../../../../assets/images/hare-gardener.png'),
  },
  {
    title: 'Precisa pra já?',
    text: 'No pedido urgente, os profissionais são avisados primeiro.',
    color: colors.category.coral,
    textColor: colors.ink,
    image: require('../../../../assets/images/hare-hello.png'),
    onPress: () => router.push({ pathname: '/orders/new', params: { urgent: '1' } }),
    cta: 'Fazer pedido urgente',
  },
];

const HEIGHT = 168;
const GAP = spacing.md;

/** How Lebre works, told by the hares, one step per slide. Takes the place of the urgent-order card on the home screen. */
export function HowItWorksCarousel() {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    setIndex(Math.round(e.nativeEvent.contentOffset.x / (width + GAP)));
  }

  return (
    <View style={{ gap: spacing.sm }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={width + GAP}
          decelerationRate="fast"
          disableIntervalMomentum
          onScroll={onScroll}
          scrollEventThrottle={32}
          contentContainerStyle={{ gap: GAP }}
        >
          {SLIDES.map((s) => (
            <SlideCard key={s.title} slide={s} width={width} />
          ))}
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityLabel={`Passo ${index + 1} de ${SLIDES.length}`}>
        {SLIDES.map((s, i) => (
          <View key={s.title} style={{ width: i === index ? 22 : 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: i === index ? colors.ink : colors.white }} />
        ))}
      </View>
    </View>
  );
}

function SlideCard({ slide: s, width }: { slide: Slide; width: number }) {
  const body = (
    <Sticker color={s.color} style={{ width }} contentStyle={{ height: HEIGHT, flexDirection: 'row' }}>
      <View style={{ flex: 1, padding: spacing.lg, paddingRight: 0, gap: spacing.xs, justifyContent: 'center' }}>
        <AppText variant="h2" color={s.textColor}>
          {s.title}
        </AppText>
        <AppText variant="small" color={s.textColor}>
          {s.text}
        </AppText>
        {s.cta && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: spacing.xs, backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Zap size={14} color={colors.yellow} fill={colors.yellow} />
            <AppText variant="small" color={colors.white} style={{ fontWeight: '800' }}>
              {s.cta}
            </AppText>
          </View>
        )}
      </View>
      <Image source={s.image} style={{ width: Math.min(140, width * 0.36), height: HEIGHT - shadowOffset - spacing.sm, alignSelf: 'flex-end', marginRight: spacing.sm }} contentFit="contain" contentPosition="bottom" />
    </Sticker>
  );
  if (!s.onPress) return body;
  return (
    <Pressable onPress={s.onPress} accessibilityRole="button" accessibilityLabel={`${s.title} ${s.cta}`}>
      {body}
    </Pressable>
  );
}
