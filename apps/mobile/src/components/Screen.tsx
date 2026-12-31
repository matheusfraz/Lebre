import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Keyboard, Platform, RefreshControl, ScrollView, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { GridBackground } from './GridBackground';
import { KeyboardFit, useAndroidKeyboardOpen } from './KeyboardFit';
import { usePulledRefresh, type Refresh } from './usePulledRefresh';

export type ViewHandle = React.ComponentRef<typeof View>;
type Target = RefObject<ViewHandle | null>;
const PinContext = createContext<(target: Target | null) => void>(() => {});
/**
 * While `active`, keeps a part of the screen at its top, e.g. a search field whose results show below it, above
 * the keyboard. `content` is what changes under it (the results). Call it from a component inside the `Screen`.
 */
export function useKeepAtTop(target: Target, active: boolean, content?: unknown) {
  const pin = useContext(PinContext);
  useEffect(() => {
    if (!active) return;
    pin(target);
    const shown = Keyboard.addListener('keyboardDidShow', () => pin(target));
    return () => {
      shown.remove();
      pin(null);
    };
  }, [active, pin, target, content]);
}

/** Space kept above a field scrolled into view, enough for its label. */
const LABEL_ROOM = 56;

interface ScreenProps {
  children: ReactNode;
  /** Full-width top of the page, above the padded content and scrolling with it (see `TabPage`). */
  hero?: ReactNode;
  /** Color behind the status bar. */
  topColor?: string;
  /** Color of the pull-to-refresh spinner. */
  refreshColor?: string;
  /** Pinned to the bottom (main action). On Android it goes to the end of the content while typing, to leave room for the fields. */
  footer?: ReactNode;
  scroll?: boolean;
  grid?: boolean;
  background?: string;
  edges?: Edge[];
  /** Pulling the page down loads it again. */
  onRefresh?: Refresh;
  /** Whether this is the page on the screen, for one that stays open behind others, such as a tab. */
  focused?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  hero,
  topColor,
  refreshColor = colors.purple,
  footer,
  scroll = true,
  grid = true,
  background = colors.lavender,
  edges = ['top'],
  onRefresh,
  focused,
  contentStyle,
}: ScreenProps) {
  const typing = useAndroidKeyboardOpen();
  const { refreshing, onRefresh: onPull } = usePulledRefresh(onRefresh);
  const footerInContent = !!footer && scroll && typing;
  const content = [{ padding: spacing.xl, paddingBottom: footer ? spacing.lg : spacing.xxl * 3, gap: spacing.lg }, contentStyle];
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<ViewHandle>(null);
  const pinned = useRef<Target | null>(null);
  const pin = useCallback((target: Target | null) => {
    pinned.current = target;
    if (!target?.current || !contentRef.current) return;
    target.current.measureLayout(contentRef.current, (_x: number, y: number) =>
      scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.lg), animated: true }),
    );
  }, []);

  // Android: the field being typed in is kept in view, with its label, once the keyboard has made its room.
  const offset = useRef(0);
  const viewport = useRef(0);
  // iPhone: a pull that ends while another tab is open leaves the page down, with an empty space at the top.
  // With the page open it goes up by itself, so this only acts when the page comes back.
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current && !refreshing && offset.current < 0) scrollRef.current?.scrollTo({ y: 0, animated: false });
    wasFocused.current = focused;
  }, [focused, refreshing]);
  const fieldHeight = useRef(0);
  const showField = useCallback(() => {
    if (Platform.OS !== 'android' || !Keyboard.isVisible()) return;
    if (pinned.current) return pin(pinned.current);
    const field = TextInput.State.currentlyFocusedInput();
    if (!field || !contentRef.current) return;
    field.measureLayout(contentRef.current, (_x: number, y: number, _width: number, height: number) => {
      fieldHeight.current = height;
      const top = y - LABEL_ROOM;
      const bottom = y + height + spacing.xl;
      const visibleBottom = offset.current + viewport.current;
      // The end of a long text wins over its label: that is where the cursor is.
      if (bottom > visibleBottom) scrollRef.current?.scrollTo({ y: Math.max(0, bottom - viewport.current), animated: true });
      else if (top < offset.current && y < offset.current) scrollRef.current?.scrollTo({ y: Math.max(0, top), animated: true });
    });
  }, [pin]);
  /** A text field that gained a line may have grown behind the keyboard; other changes in the content leave the scroll alone. */
  const followGrowth = useCallback(() => {
    if (Platform.OS !== 'android' || !Keyboard.isVisible()) return;
    const field = TextInput.State.currentlyFocusedInput();
    if (!field || !contentRef.current) return;
    field.measureLayout(contentRef.current, (_x: number, _y: number, _width: number, height: number) => {
      if (height > fieldHeight.current) showField();
    });
  }, [showField]);

  return (
    <PinContext.Provider value={pin}>
      <View style={{ flex: 1, backgroundColor: background }}>
        {grid && <GridBackground />}
        {/* One point goes under the scroll view: on some screens the background showed between the two as a thin line. */}
        {topColor && <SafeAreaView edges={['top']} style={{ backgroundColor: topColor, marginBottom: -1 }} />}
        <SafeAreaView edges={topColor ? edges.filter((e) => e !== 'top') : edges} style={{ flex: 1 }}>
          <KeyboardFit>
            {scroll ? (
              <ScrollView
                ref={scrollRef}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={(e) => {
                  offset.current = e.nativeEvent.contentOffset.y;
                }}
                onLayout={(e) => {
                  viewport.current = e.nativeEvent.layout.height;
                  showField();
                }}
                onContentSizeChange={followGrowth}
                refreshControl={
                  onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onPull} tintColor={refreshColor} /> : undefined
                }
              >
                <View ref={contentRef} collapsable={false} onFocus={() => setTimeout(showField, 50)}>
                  {hero}
                  <View style={content}>
                    {children}
                    {footerInContent && footer}
                  </View>
                </View>
              </ScrollView>
            ) : (
              <View style={[{ flex: 1 }, content]}>{children}</View>
            )}
            {footer && !footerInContent && (
              <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.md, paddingTop: spacing.sm }}>
                {footer}
              </SafeAreaView>
            )}
          </KeyboardFit>
        </SafeAreaView>
      </View>
    </PinContext.Provider>
  );
}
