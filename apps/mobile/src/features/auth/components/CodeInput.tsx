import { TextInput, View } from 'react-native';
import { AppText } from '@/components';
import { colors, radius, spacing } from '@/theme';

export const CODE_LENGTH = 6;

interface CodeInputProps {
  value: string;
  onChange: (code: string) => void;
  /** Called once all 6 digits are typed (or pasted, or filled by the keyboard's suggestion). */
  onComplete: (code: string) => void;
  /** 'email' for the sign-in code, 'sms' for the professional's phone confirmation: the keyboard suggests the code it received. */
  source: 'email' | 'sms';
}

/**
 * Six boxes for a one-time code, under one transparent input that covers them all.
 * Tapping any box focuses it; a long press opens the system menu so the whole code can be pasted at once.
 * Used by the e-mail sign-in and the professional's phone confirmation.
 */
export function CodeInput({ value, onChange, onComplete, source }: CodeInputProps) {
  return (
    <View>
      <View pointerEvents="none" style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' }}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              aspectRatio: 0.8,
              borderWidth: 2.5,
              borderColor: colors.ink,
              borderRadius: radius.md,
              backgroundColor: i === value.length ? colors.yellowSoft : colors.white,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="h1">{value[i] ?? ''}</AppText>
          </View>
        ))}
      </View>
      <TextInput
        value={value}
        onChangeText={(t) => {
          let digits = t.replace(/\D/g, '');
          // A code pasted over digits already typed: keep the pasted code, not the old start.
          if (digits.length > CODE_LENGTH) digits = digits.slice(-CODE_LENGTH);
          onChange(digits);
          if (digits.length === CODE_LENGTH) onComplete(digits);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={source === 'sms' ? 'sms-otp' : 'one-time-code'}
        autoFocus
        accessibilityLabel="Código de 6 dígitos"
        caretHidden
        selectionColor="transparent"
        // Covers the boxes so a tap or long press anywhere on them reaches the input; its own text stays invisible.
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          color: 'transparent',
          backgroundColor: 'transparent',
          fontSize: 1,
        }}
      />
    </View>
  );
}
