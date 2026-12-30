import { useRef, type ComponentProps, type ComponentRef } from 'react';
import { Keyboard, Pressable, View, type TextInput } from 'react-native';
import { colors } from '@/theme';
import { TextField } from './TextField';

interface MoneyFieldProps extends Omit<ComponentProps<typeof TextField>, 'ref' | 'value' | 'onChangeText' | 'keyboardType' | 'selection'> {
  cents: number;
  onChangeCents: (cents: number) => void;
  /** A digit that would go over it is ignored. */
  maxCents: number;
}

/** Always with the cents, unlike `formatBRL`: the digits must not jump while typing. */
const withCents = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });

/**
 * A price typed as in bank apps: starts at R$ 0,00, each digit comes in on the right and pushes the others to the left
 * (3, 5, 0, 0, 0 is R$ 350,00), and erasing takes the last one out.
 */
export function MoneyField({ cents, onChangeCents, maxCents, style, ...rest }: MoneyFieldProps) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const text = withCents(cents);

  function open() {
    // On Android the back button hides the keyboard but keeps the focus, and focusing again would not bring it back.
    if (input.current?.isFocused() && !Keyboard.isVisible()) input.current.blur();
    input.current?.focus();
  }

  // The touch goes to the Pressable, not to the text: a tap in the middle of the number would put the next digit there.
  return (
    <Pressable accessible={false} onPress={open}>
      <View pointerEvents="none">
        <TextField
          {...rest}
          ref={input}
          accessibilityLabel={rest.accessibilityLabel ?? rest.label}
          accessibilityValue={{ text }}
          keyboardType="number-pad"
          value={text}
          selection={{ start: text.length, end: text.length }}
          onChangeText={(typed) => {
            const next = Number(typed.replace(/\D/g, ''));
            if (next <= maxCents) onChangeCents(next);
          }}
          style={[!cents && { color: colors.subtle }, style]}
        />
      </View>
    </Pressable>
  );
}
