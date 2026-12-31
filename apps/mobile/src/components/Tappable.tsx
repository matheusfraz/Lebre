import { useState, type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { nativeDriver } from './motion';

interface TappableProps extends Omit<PressableProps, 'children' | 'style'> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Of the part that shrinks. */
  innerStyle?: StyleProp<ViewStyle>;
  /** How small it gets under the finger. A wide card needs less than a small button. */
  to?: number;
}

/** A button or card that gives way under the finger and springs back. */
export function Tappable({ children, style, innerStyle, to = 0.975, onPressIn, onPressOut, ...rest }: TappableProps) {
  const [scale] = useState(() => new Animated.Value(1));
  const move = (toValue: number) =>
    Animated.spring(scale, {
      toValue,
      speed: toValue < 1 ? 60 : 22,
      bounciness: toValue < 1 ? 0 : 9,
      useNativeDriver: nativeDriver,
    }).start();
  return (
    <Pressable
      {...rest}
      style={style}
      onPressIn={(e) => {
        move(to);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        move(1);
        onPressOut?.(e);
      }}
    >
      <Animated.View style={[innerStyle, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
