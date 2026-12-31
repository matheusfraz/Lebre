import type { LucideIcon } from 'lucide-react-native';
import { forwardRef, useState } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { useAndroidLetterSize } from './letterSize';

interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string;
  icon?: LucideIcon;
  right?: React.ReactNode;
}

export const TextField = forwardRef<React.ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  { label, hint, error, icon: Icon, right, multiline, style, onFocus, onBlur, ...rest },
  ref,
) {
  const letters = useAndroidLetterSize();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.sm }}>
      {label && <AppText variant="h3">{label}</AppText>}
      <View
        style={{
          flexDirection: 'row',
          alignItems: multiline ? 'flex-start' : 'center',
          paddingHorizontal: spacing.lg,
          gap: spacing.md,
          borderRadius: 18,
          // Always the same width: the field does not move when it is tapped.
          borderWidth: 2,
          borderColor: error ? colors.danger : focused ? colors.purple : colors.gridLine,
          backgroundColor: colors.white,
        }}
      >
        {Icon && (
          <Icon
            size={22}
            color={focused ? colors.purple : colors.muted}
            strokeWidth={2.5}
            style={multiline ? { marginTop: 16 } : undefined}
          />
        )}
        <TextInput
          ref={ref}
          allowFontScaling={letters === undefined}
          placeholderTextColor={colors.subtle}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            {
              flex: 1,
              fontSize: 17 * (letters ?? 1),
              color: colors.text,
              minHeight: multiline ? 120 : 54,
              paddingVertical: multiline ? spacing.lg : 0,
              textAlignVertical: multiline ? 'top' : 'center',
            },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
            style,
          ]}
          {...rest}
        />
        {right}
      </View>
      {(error || hint) && (
        <AppText variant="small" color={error ? colors.danger : colors.muted}>
          {error ?? hint}
        </AppText>
      )}
    </View>
  );
});
