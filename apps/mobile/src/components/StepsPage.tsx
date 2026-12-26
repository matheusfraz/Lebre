import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { border, colors, pageStyles, spacing } from '@/theme';
import { FittedText } from './FittedText';
import { GridBackground } from './GridBackground';
import { Header } from './Header';
import { Screen } from './Screen';
import { PAGE_MARGIN } from './TabPage';

export interface Steps {
  labels: string[];
  /** Index of the current step; the earlier ones are done. */
  current: number;
  icon: LucideIcon;
  /** It ended here, without reaching the next steps. */
  stopped?: boolean;
}

interface StepsPageProps {
  title?: string;
  /** The path under the title. Without it the top has only the title. */
  steps?: Steps;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}

/** An order or its service: a purple top with the way back and the path from the order to the finished service, over the graph paper. */
export function StepsPage({ title, steps, children, ...screen }: StepsPageProps) {
  const look = pageStyles.orders;
  const focused = useIsFocused();
  const hero = (
    <View>
      {/* Pulling the page down on an iPhone shows what is above it: the same color. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: -600, height: 600, backgroundColor: look.color }} />
      <View
        style={{
          overflow: 'hidden',
          paddingTop: spacing.sm,
          paddingBottom: spacing.md,
          gap: spacing.md,
          borderBottomWidth: border.width,
          borderColor: border.color,
        }}
      >
        <GridBackground color={look.color} line={look.gridLine} />
        <View style={{ paddingHorizontal: PAGE_MARGIN }}>
          <Header title={title} color={look.onColor} small />
        </View>
        {steps && <StepTrack {...steps} />}
      </View>
    </View>
  );
  return (
    <Screen
      {...screen}
      hero={hero}
      topColor={look.color}
      refreshColor={look.onColor}
      contentStyle={{ paddingTop: spacing.lg, paddingHorizontal: PAGE_MARGIN }}
    >
      {focused && <StatusBar style={look.statusBar} />}
      {children}
    </Screen>
  );
}

const DOT = 30;
const LINE = 5;

function StepTrack({ labels, current, icon: Icon, stopped }: Steps) {
  // On the narrowest phones five names side by side would touch.
  const small = useWindowDimensions().width < 350;
  /** From the middle of the first step to the middle of the last. */
  const half = 50 / labels.length;
  const line = { position: 'absolute', top: (DOT - LINE) / 2, height: LINE, left: `${half}%` } as const;
  return (
    <View
      accessible
      accessibilityLabel={`Etapa ${current + 1} de ${labels.length}: ${labels[current]}`}
      style={{ flexDirection: 'row', marginHorizontal: spacing.sm }}
    >
      <View style={[line, { right: `${half}%`, backgroundColor: '#9A82F9' }]} />
      <View style={[line, { width: `${current * half * 2}%`, backgroundColor: colors.yellow }]} />
      {labels.map((label, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View
              style={{
                width: DOT,
                height: DOT,
                borderRadius: DOT / 2,
                borderWidth: border.width,
                borderColor: done || now ? colors.ink : '#A893FF',
                backgroundColor: done ? colors.white : !now ? colors.purpleDark : stopped ? colors.category.coral : colors.yellow,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {done ? (
                <Check size={16} color={colors.ink} strokeWidth={3.25} />
              ) : now ? (
                <Icon size={15} color={colors.ink} strokeWidth={2.75} />
              ) : null}
            </View>
            <FittedText
              variant="small"
              color={done || now ? colors.white : colors.purpleLight}
              maxFontSizeMultiplier={1.1}
              style={{ fontSize: small ? 11.5 : 13, lineHeight: 17, fontWeight: now ? '800' : '600' }}
            >
              {label}
            </FittedText>
          </View>
        );
      })}
    </View>
  );
}
