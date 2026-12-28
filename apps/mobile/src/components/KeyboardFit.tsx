import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, View, type KeyboardEvent } from 'react-native';

type Handle = React.ComponentRef<typeof View>;

/** The keyboard arrives in steps (event, window resize, new layout), in an order that changes with the phone: measure again after each. */
const REMEASURE_MS = [0, 120, 350];

/** Whether the Android keyboard is open. Always false on iPhone, whose screens need no change for it. */
export function useAndroidKeyboardOpen(): boolean {
  const [open, setOpen] = useState(() => Platform.OS === 'android' && Keyboard.isVisible());
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return open;
}

/**
 * Keeps its content above the keyboard. iPhone: React Native's own KeyboardAvoidingView. Android: some phones
 * shrink the window for the keyboard and others draw the keyboard over it, so neither "always pad" nor "never
 * pad" is right. Here the part really covered is measured, and only that is padded: nothing when the window shrank.
 */
export function KeyboardFit({ children }: { children: ReactNode }) {
  return Platform.OS === 'ios' ? <AvoidingFit>{children}</AvoidingFit> : <MeasuredFit>{children}</MeasuredFit>;
}

/**
 * KeyboardAvoidingView only knows where it starts inside its parent. With something above that parent, like the colored top of a
 * chat, it would leave the content behind the keyboard by that height, so the difference to the real place on the screen is given to it.
 */
function AvoidingFit({ children }: { children: ReactNode }) {
  const content = useRef<Handle>(null);
  const [above, setAbove] = useState(0);
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
      keyboardVerticalOffset={above}
      onLayout={(e) => {
        const { y } = e.nativeEvent.layout;
        content.current?.measureInWindow((_x, top) => setAbove(Math.max(0, Math.round(top - y))));
      }}
    >
      <View ref={content} collapsable={false} style={{ flex: 1 }}>
        {children}
      </View>
    </KeyboardAvoidingView>
  );
}

function MeasuredFit({ children }: { children: ReactNode }) {
  const box = useRef<Handle>(null);
  const keyboard = useRef<{ top: number; height: number } | null>(null);
  /** Height without the keyboard: the tallest seen, because the shrink can come before the keyboard event. */
  const fullHeight = useRef(0);
  const [covered, setCovered] = useState(0);

  const measure = useCallback(() => {
    if (!keyboard.current) return setCovered(0);
    box.current?.measureInWindow((_x, y, _width, height) => {
      const kb = keyboard.current;
      if (!kb) return setCovered(0);
      const shrank = fullHeight.current - height > kb.height / 2;
      setCovered(shrank ? 0 : Math.max(0, Math.round(y + height - kb.top)));
    });
  }, []);

  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    const settle = () => {
      timers.forEach(clearTimeout);
      timers = REMEASURE_MS.map((ms) => setTimeout(measure, ms));
    };
    const show = ({ endCoordinates: at }: Pick<KeyboardEvent, 'endCoordinates'>) => {
      keyboard.current = { top: at.screenY, height: at.height };
      settle();
    };
    // A screen can open with the keyboard already up, left there by the one before.
    const now = Keyboard.isVisible() ? Keyboard.metrics() : undefined;
    if (now) show({ endCoordinates: now });
    const shown = Keyboard.addListener('keyboardDidShow', show);
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboard.current = null;
      settle();
    });
    return () => {
      timers.forEach(clearTimeout);
      shown.remove();
      hidden.remove();
    };
  }, [measure]);

  return (
    <View
      ref={box}
      collapsable={false}
      style={{ flex: 1, paddingBottom: covered }}
      onLayout={(e) => {
        fullHeight.current = Math.max(fullHeight.current, e.nativeEvent.layout.height);
        measure();
      }}
    >
      {children}
    </View>
  );
}
