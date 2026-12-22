import { createContext, useCallback, useContext, useRef, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { GridBackground } from './GridBackground';

export type ViewHandle = React.ComponentRef<typeof View>;
type Reveal = (target: RefObject<ViewHandle | null>) => void;
const RevealContext = createContext<Reveal>(() => {});
/** Scrolls the screen so a part of it sits at the top, e.g. a search field whose results show below it, above the keyboard. */
export const useRevealInScreen = () => useContext(RevealContext);

interface ScreenProps {
  children: ReactNode;
  /** Pinned to the bottom (main action). */
  footer?: ReactNode;
  scroll?: boolean;
  grid?: boolean;
  background?: string;
  edges?: Edge[];
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  footer,
  scroll = true,
  grid = true,
  background = colors.lavender,
  edges = ['top'],
  refreshing,
  onRefresh,
  contentStyle,
}: ScreenProps) {
  const content = [{ padding: spacing.xl, paddingBottom: footer ? spacing.lg : spacing.xxl * 3, gap: spacing.lg }, contentStyle];
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<ViewHandle>(null);
  const reveal = useCallback<Reveal>((target) => {
    if (!target.current || !contentRef.current) return;
    target.current.measureLayout(contentRef.current, (_x: number, y: number) =>
      scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.lg), animated: true }),
    );
  }, []);
  return (
    <RevealContext.Provider value={reveal}>
      <View style={{ flex: 1, backgroundColor: background }}>
        {grid && <GridBackground />}
        <SafeAreaView edges={edges} style={{ flex: 1 }}>
          {/* iPhone only: Android already shrinks the window for the keyboard (adjustResize), and padding there would count it twice. */}
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {scroll ? (
              <ScrollView
                ref={scrollRef}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                refreshControl={
                  onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.purple} /> : undefined
                }
              >
                <View ref={contentRef} collapsable={false} style={content}>
                  {children}
                </View>
              </ScrollView>
            ) : (
              <View style={[{ flex: 1 }, content]}>{children}</View>
            )}
            {footer && (
              <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.md, paddingTop: spacing.sm }}>
                {footer}
              </SafeAreaView>
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    </RevealContext.Provider>
  );
}
