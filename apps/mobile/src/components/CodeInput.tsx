import { Platform, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { AppText } from './AppText';

interface CodeBoxesProps {
  code: string;
  length: number;
  /** Someone types here: the box of the next digit stands out. Without it the code is only shown. */
  typing?: boolean;
  /** Boxes this tall. Without it they are a little taller than wide. */
  height?: number;
  /** Of the boxes, when the code is only shown. */
  color?: string;
}

/** A code in one box per digit. */
export function CodeBoxes({ code, length, typing, height, color = colors.yellow }: CodeBoxesProps) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {Array.from({ length }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            ...(height ? { height } : { aspectRatio: 0.8 }),
            borderWidth: 2,
            borderColor: colors.control,
            borderRadius: radius.md,
            backgroundColor: !typing ? color : i === code.length ? colors.yellowSoft : colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="h1" maxFontSizeMultiplier={1.2}>
            {code[i] ?? ''}
          </AppText>
        </View>
      ))}
    </View>
  );
}

interface CodeInputProps {
  length: number;
  value: string;
  onChange: (code: string) => void;
  /** Called once all the digits are typed (or pasted, or filled by the keyboard's suggestion). */
  onComplete: (code: string) => void;
  /** 'email' for the sign-in code, 'sms' for the professional's phone: the keyboard suggests the code it received. 'person': someone says it. */
  source: 'email' | 'sms' | 'person';
  height?: number;
  disabled?: boolean;
}

/**
 * The boxes of a code under one transparent input that covers them all. Tapping any box focuses it; a long press opens the
 * system menu so the whole code can be pasted at once. Used by the e-mail sign-in, the professional's phone confirmation
 * and the client's code that starts a service.
 */
export function CodeInput({ length, value, onChange, onComplete, source, height, disabled }: CodeInputProps) {
  const received = source !== 'person';
  return (
    <View>
      <View pointerEvents="none">
        <CodeBoxes code={value} length={length} height={height} typing />
      </View>
      <TextInput
        value={value}
        editable={!disabled}
        onChangeText={(t) => {
          let digits = t.replace(/\D/g, '');
          // A code pasted over digits already typed: keep the pasted code, not the old start.
          if (digits.length > length) digits = digits.slice(-length);
          onChange(digits);
          if (digits.length === length) onComplete(digits);
        }}
        keyboardType="number-pad"
        textContentType={received ? 'oneTimeCode' : 'none'}
        autoComplete={!received ? 'off' : source === 'sms' ? 'sms-otp' : 'one-time-code'}
        autoFocus={received}
        accessibilityLabel={`Código de ${length} dígitos`}
        caretHidden
        selectionColor="transparent"
        // Covers the boxes so a tap or long press anywhere on them reaches the input; its own text stays invisible.
        style={[
          { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, color: 'transparent', backgroundColor: 'transparent', fontSize: 1 },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
        ]}
      />
    </View>
  );
}
