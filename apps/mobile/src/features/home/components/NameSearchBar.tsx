import { Search, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { Sticker, useAndroidLetterSize, useKeepAtTop, type ViewHandle } from '@/components';
import { colors, spacing } from '@/theme';

interface NameSearchBarProps {
  value: string;
  onChange: (text: string) => void;
  /** Showing results: what was above the field is gone, so it goes to the top again. */
  searching: boolean;
}

/** Search of professionals by name. On Android it goes to the top of the screen while typing, so the results fit above the keyboard. */
export function NameSearchBar({ value, onChange, searching }: NameSearchBarProps) {
  const letters = useAndroidLetterSize();
  const box = useRef<ViewHandle>(null);
  const [focused, setFocused] = useState(false);
  useKeepAtTop(box, focused && Platform.OS === 'android', searching);
  return (
    <View ref={box} collapsable={false}>
      <Sticker
        shadow={searching}
        contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, height: 58 }}
      >
        <Search size={22} color={colors.ink} strokeWidth={2.75} style={{ flexShrink: 0 }} />
        <TextInput
          allowFontScaling={letters === undefined}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Buscar profissional pelo nome"
          placeholderTextColor={colors.subtle}
          accessibilityRole="search"
          accessibilityLabel="Buscar profissional pelo nome"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="search"
          style={[
            { flex: 1, minWidth: 0, fontSize: 17 * (letters ?? 1), color: colors.text, height: '100%' },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
          ]}
        />
        {value.length > 0 && (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Limpar busca" hitSlop={10}>
            <X size={20} color={colors.muted} strokeWidth={2.75} />
          </Pressable>
        )}
      </Sticker>
    </View>
  );
}
