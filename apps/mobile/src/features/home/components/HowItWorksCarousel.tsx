import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { Zap } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, View } from 'react-native';
import { AppText, FittedText, GridBackground, PAGE_MARGIN, Sticker } from '@/components';
import { colors, pageStyles, radius, spacing } from '@/theme';

interface SlideLook {
  color: string;
  /** Graph paper of the slide, lighter than its color. */
  gridLine: string;
  /** White, except over the yellow, where it cannot be read. */
  textColor: string;
}

/**
 * Colors as strong as each other, worked out in OKLCH from the purple of the brand. Green, blue and red have its
 * saturation (93% of the most their hue can have) and one lightness, 0.66, between the purple and the yellow. Every
 * line is as much lighter than its color as the purple one is (0.05).
 */
const LOOKS = {
  purple: { color: colors.purple, gridLine: pageStyles.home.gridLine, textColor: colors.white },
  yellow: { color: colors.yellow, gridLine: '#FDE7A6', textColor: colors.ink },
  green: { color: '#26AC68', gridLine: '#2BBE74', textColor: colors.white },
  blue: { color: '#2499E9', gridLine: '#3FA9F8', textColor: colors.white },
  red: { color: '#F84D3E', gridLine: '#F97262', textColor: colors.white },
} satisfies Record<string, SlideLook>;

interface Slide {
  /** Steps of how it works get "Passo N de 3"; the categories and urgent-order slides have none. */
  step?: number;
  title: string;
  text: string;
  look: SlideLook;
  image: number;
  /** The urgent order is a slide too, and opens the order form already marked as urgent. */
  onPress?: () => void;
  cta?: string;
}

const SLIDES: Slide[] = [
  {
    step: 1,
    title: 'Conte o que precisa',
    text: 'Mande para os profissionais da região ou direto para quem você já conhece.',
    look: LOOKS.purple,
    image: require('../../../../assets/images/hare-hello.png'),
  },
  {
    step: 2,
    title: 'Receba até 5 orçamentos',
    text: 'Quem está perto responde rápido. Compare preço, nota e prazo.',
    look: LOOKS.yellow,
    image: require('../../../../assets/images/hare-electrician-yellow.png'),
  },
  {
    step: 3,
    title: 'Combine direto, sem taxa',
    text: 'Você paga o profissional e o Lebre não cobra nada. No fim, um avalia o outro.',
    look: LOOKS.green,
    image: require('../../../../assets/images/hare-gardener-green.png'),
  },
  {
    title: 'Do cano ao jardim',
    text: 'Encanador, eletricista, pintor, diarista e muito mais, perto de você.',
    look: LOOKS.blue,
    image: require('../../../../assets/images/hare-plumber.png'),
  },
  {
    title: 'Precisa pra já?',
    text: 'No pedido urgente, quem está perto é avisado primeiro.',
    look: LOOKS.red,
    image: require('../../../../assets/images/hare-urgent-red.png'),
    onPress: () => router.push({ pathname: '/orders/new', params: { urgent: '1' } }),
    cta: 'Pedido urgente',
  },
];

const HEIGHT = 176;
const GAP = spacing.md;
/** Every hare image is a square with the hare at the same height and its feet on the same line, so all slides match. */
const STAGE = 136;
const DISC = 112;

/** Time each slide stays before the carousel moves on by itself. */
const AUTOPLAY_MS = 5000;

/**
 * How Lebre works, told by the hares, one step per slide, and the way to an urgent order.
 * It moves on by itself every 5 seconds (back to the first after the last). Once the person drags it, it stays put
 * until they leave the home screen and come back.
 */
export function HowItWorksCarousel() {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const current = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);

  // Runs while the home screen is in front; leaving it stops it, coming back starts it again (even after a drag).
  useFocusEffect(
    useCallback(() => {
      if (!width) return;
      timer.current = setInterval(() => {
        const next = (current.current + 1) % SLIDES.length;
        scroller.current?.scrollTo({ x: next * (width + GAP), animated: true });
      }, AUTOPLAY_MS);
      return stop;
    }, [width, stop]),
  );

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    const i = Math.min(SLIDES.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / (width + GAP))));
    current.current = i;
    setIndex(i);
  }

  return (
    <View style={{ gap: spacing.sm }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={width + GAP}
          decelerationRate="fast"
          disableIntervalMomentum
          onScroll={onScroll}
          onScrollBeginDrag={stop}
          scrollEventThrottle={32}
          // Up to the edges of the phone, so a slide does not disappear at the margin of the page.
          style={{ marginHorizontal: -PAGE_MARGIN }}
          contentContainerStyle={{ gap: GAP, paddingHorizontal: PAGE_MARGIN }}
        >
          {SLIDES.map((s) => (
            <SlideCard key={s.title} slide={s} width={width} />
          ))}
        </ScrollView>
      )}
      <View
        style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}
        accessible
        accessibilityLabel={`Cartão ${index + 1} de ${SLIDES.length}`}
      >
        {SLIDES.map((s, i) => (
          <View
            key={s.title}
            style={{
              width: i === index ? 22 : 8,
              height: 8,
              borderRadius: 4,
              borderWidth: 1.5,
              borderColor: colors.ink,
              backgroundColor: i === index ? colors.ink : colors.white,
            }}
          />
        ))}
      </View>
    </View>
  );
}

function SlideCard({ slide: s, width }: { slide: Slide; width: number }) {
  const steps = SLIDES.filter((x) => x.step).length;
  // Small phones get a smaller stage, so the text keeps room.
  const stage = width < 330 ? 108 : STAGE;
  const disc = Math.round((stage * DISC) / STAGE);
  // Every slide is as tall as the tallest one (the row stretches them); HEIGHT is the usual size.
  const body = (
    <Sticker
      shadow={false}
      color={s.look.color}
      style={{ flex: 1 }}
      contentStyle={{ flex: 1, minHeight: HEIGHT, flexDirection: 'row', alignItems: 'stretch' }}
    >
      <GridBackground cell={32} color={s.look.color} line={s.look.gridLine} />
      <View style={{ flex: 1, paddingVertical: spacing.lg, paddingLeft: spacing.lg, gap: 6, justifyContent: 'center' }}>
        {s.step && (
          <AppText variant="small" color={s.look.textColor} style={{ fontWeight: '800', opacity: 0.9 }}>
            Passo {s.step} de {steps}
          </AppText>
        )}
        <AppText variant="h2" color={s.look.textColor}>
          {s.title}
        </AppText>
        <AppText variant="small" color={s.look.textColor} style={{ fontWeight: '600' }}>
          {s.text}
        </AppText>
        {s.cta && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              alignSelf: 'flex-start',
              marginTop: 2,
              backgroundColor: colors.ink,
              borderRadius: radius.pill,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}
          >
            <Zap size={14} color={colors.yellow} fill={colors.yellow} />
            <FittedText variant="small" color={colors.white} style={{ fontWeight: '800' }}>
              {s.cta}
            </FittedText>
          </View>
        )}
      </View>
      {/* Same stage on every slide: a white disc with the hare standing on it, centered on the right. */}
      <View style={{ width: stage, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            position: 'absolute',
            width: disc,
            height: disc,
            borderRadius: disc / 2,
            borderWidth: 2.5,
            borderColor: colors.ink,
            backgroundColor: colors.white,
          }}
        />
        <Image source={s.image} style={{ width: stage - spacing.sm, height: stage - spacing.sm }} contentFit="contain" />
      </View>
    </Sticker>
  );
  if (!s.onPress) return <View style={{ width }}>{body}</View>;
  return (
    <Pressable onPress={s.onPress} accessibilityRole="button" accessibilityLabel={`${s.title} ${s.cta}`} style={{ width }}>
      {body}
    </Pressable>
  );
}
