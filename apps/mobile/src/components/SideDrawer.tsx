import { type ReactNode, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Animated, Modal, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { colors, HERO_RADIUS } from '@/theme';

/** The screen behind stays in sight, wide enough to tap. */
const SLIVER = 46;
const MAX_WIDTH = 400;

interface SideDrawerProps {
  open: boolean;
  /** Asks to close: a tap outside, a swipe to the right or the Android back button. */
  onClose: () => void;
  /** It finished sliding out: the moment to open another screen. */
  onClosed?: () => void;
  children: ReactNode;
}

/** A panel that slides in from the right, over the screen. */
export function SideDrawer({ open, onClose, onClosed, children }: SideDrawerProps) {
  const width = Math.min(useWindowDimensions().width - SLIVER, MAX_WIDTH);
  const [x] = useState(() => new Animated.Value(width));
  // It stays mounted while it slides out.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const closed = useEffectEvent(() => {
    setMounted(false);
    onClosed?.();
  });
  useEffect(() => {
    if (!mounted) return;
    const slide = Animated.timing(x, {
      toValue: open ? 0 : width,
      duration: open ? 260 : 180,
      easing: (t) => (open ? 1 - (1 - t) ** 3 : t * t),
      useNativeDriver: Platform.OS !== 'web',
    });
    slide.start(({ finished }) => {
      if (finished && !open) closed();
    });
    return () => slide.stop();
  }, [open, mounted, width, x]);

  const swipe = useMemo(() => {
    const back = () => Animated.spring(x, { toValue: 0, bounciness: 0, useNativeDriver: Platform.OS !== 'web' }).start();
    return PanResponder.create({
      // Clearly sideways: anything else scrolls the list.
      onMoveShouldSetPanResponderCapture: (_e, g) => g.dx > 12 && g.dx > 2 * Math.abs(g.dy),
      onPanResponderMove: (_e, g) => x.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_e, g) => (g.dx > width * 0.3 || g.vx > 0.5 ? onClose() : back()),
      onPanResponderTerminate: back,
    });
  }, [x, width, onClose]);

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: 'rgba(24,14,66,0.55)', opacity: x.interpolate({ inputRange: [0, width], outputRange: [1, 0] }) },
        ]}
      >
        <Pressable onPress={onClose} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Fechar" />
      </Animated.View>
      <Animated.View
        {...swipe.panHandlers}
        accessibilityViewIsModal
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          right: 0,
          width,
          backgroundColor: colors.white,
          borderTopLeftRadius: HERO_RADIUS,
          borderBottomLeftRadius: HERO_RADIUS,
          overflow: 'hidden',
          transform: [{ translateX: x }],
        }}
      >
        {children}
      </Animated.View>
    </Modal>
  );
}
