import type { LucideIcon } from 'lucide-react-native';
import { forwardRef } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { AppText } from './AppText';
import { useAndroidLetterSize } from './letterSize';
import { Sticker } from './Sticker';

interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string;
  icon?: LucideIcon;
  right?: React.ReactNode;
}

export const TextField = forwardRef<React.ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  { label, hint, error, icon: Icon, right, multiline, style, ...rest },
  ref,
) {
  const letters = useAndroidLetterSize();
  return (
    <View style={{ gap: spacing.sm }}>
      {label && <AppText variant="h3">{label}</AppText>}
      <Sticker
        rounded={radius.lg}
        contentStyle={{
          flexDirection: 'row',
          alignItems: multiline ? 'flex-start' : 'center',
          paddingHorizontal: spacing.lg,
          gap: spacing.md,
        }}
      >
        {Icon && <Icon size={24} color={colors.ink} strokeWidth={2.5} style={multiline ? { marginTop: 16 } : undefined} />}
        <TextInput
          ref={ref}
          allowFontScaling={letters === undefined}
          placeholderTextColor={colors.subtle}
          multiline={multiline}
          style={[
            {
              flex: 1,
              fontSize: 17 * (letters ?? 1),
              color: colors.text,
              minHeight: multiline ? 120 : 58,
              paddingVertical: multiline ? spacing.lg : 0,
              textAlignVertical: multiline ? 'top' : 'center',
            },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
            style,
          ]}
          {...rest}
        />
        {right}
      </Sticker>
      {(error || hint) && (
        <AppText variant="small" color={error ? colors.danger : colors.muted}>
          {error ?? hint}
        </AppText>
      )}
    </View>
  );
});
