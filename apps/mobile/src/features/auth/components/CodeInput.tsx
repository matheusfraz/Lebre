import { useRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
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

/** Six boxes for a one-time code, over one hidden input. Used by the e-mail sign-in and the professional's phone confirmation. */
export function CodeInput({ value, onChange, onComplete, source }: CodeInputProps) {
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <>
      <Pressable onPress={() => input.current?.focus()} style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' }}>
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
      </Pressable>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, '').slice(0, CODE_LENGTH);
          onChange(digits);
          if (digits.length === CODE_LENGTH) onComplete(digits);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={source === 'sms' ? 'sms-otp' : 'one-time-code'}
        autoFocus
        accessibilityLabel="Código de 6 dígitos"
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
      />
    </>
  );
}
