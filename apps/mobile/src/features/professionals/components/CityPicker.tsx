import { cityLabel, type City } from '@lebre/shared';
import { Check, MapPin, Search } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { AppText, Loading, Sticker, TextField, useRevealInScreen, type ViewHandle } from '@/components';
import { colors, radius, spacing } from '@/theme';
import { CITY_SEARCH_MIN_CHARS, useCitySearch } from '../api';

/**
 * The one city a professional serves, any city of Brazil. Shows the picked city; "Trocar" opens a search
 * bar and the city is picked from the list (name and state), never typed, so there are no typos and two
 * cities with the same name in different states are told apart.
 */
export function CityPicker({ value, onChange }: { value: City | undefined; onChange: (city: City) => void }) {
  const [searching, setSearching] = useState(!value);
  const [text, setText] = useState('');
  const results = useCitySearch(text);
  const typed = text.trim().length >= CITY_SEARCH_MIN_CHARS;
  // While searching, the field goes to the top of the screen so the list fits between it and the keyboard.
  const box = useRef<ViewHandle>(null);
  const reveal = useRevealInScreen();
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) return;
    reveal(box);
    const shown = Keyboard.addListener('keyboardDidShow', () => reveal(box));
    return () => shown.remove();
  }, [focused, reveal, results.data]);

  function pick(city: City) {
    onChange(city);
    setText('');
    setSearching(false);
  }

  if (value && !searching) {
    return (
      <Sticker color={colors.yellow} contentStyle={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.md }}>
        <MapPin size={22} color={colors.ink} strokeWidth={2.5} />
        <AppText variant="h3" style={{ flex: 1 }}>
          {cityLabel(value.name, value.state)}
        </AppText>
        <Pressable onPress={() => setSearching(true)} accessibilityRole="button" hitSlop={8}>
          <AppText style={{ fontWeight: '800', textDecorationLine: 'underline' }}>Trocar</AppText>
        </Pressable>
      </Sticker>
    );
  }

  return (
    <View ref={box} collapsable={false} style={{ gap: spacing.sm }}>
      <TextField
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        icon={Search}
        placeholder="Digite o nome da cidade"
        value={text}
        onChangeText={setText}
        autoCorrect={false}
        autoFocus={!!value}
        returnKeyType="search"
        accessibilityLabel="Buscar cidade"
      />
      {typed && results.isLoading && <Loading />}
      {typed && results.data && (
        <Sticker rounded={radius.lg} contentStyle={{ paddingVertical: spacing.xs }}>
          {results.data.length ? (
            results.data.map((c, i) => (
              <Pressable
                key={c.id}
                onPress={() => pick(c)}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  gap: spacing.md,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: colors.gridLine,
                  backgroundColor: pressed ? colors.yellowSoft : undefined,
                })}
              >
                <AppText style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '800' }}>{c.name}</AppText>, {c.state}
                </AppText>
                {value?.id === c.id && <Check size={20} color={colors.ink} strokeWidth={3} />}
              </Pressable>
            ))
          ) : (
            <AppText color={colors.muted} style={{ padding: spacing.lg }}>
              Nenhuma cidade com esse nome.
            </AppText>
          )}
        </Sticker>
      )}
      {value && (
        <Pressable onPress={() => setSearching(false)} accessibilityRole="button" style={{ alignSelf: 'flex-start' }} hitSlop={8}>
          <AppText color={colors.muted} style={{ textDecorationLine: 'underline' }}>
            Manter {cityLabel(value.name, value.state)}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}
