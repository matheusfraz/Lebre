import type { LucideIcon } from 'lucide-react-native';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { colors, shadowOffset } from '@/theme';
import { AppText } from './AppText';
import { Sticker } from './Sticker';

/** Smaller letters rather than a cut word, on small phones and with large letters. */
const ONE_LINE = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8, maxFontSizeMultiplier: 1.15 } as const;

interface TabCardsProps<T extends string> {
  /** `detail`: what is in the list, in two or three words. Undefined while it loads. */
  tabs: { value: T; label: string; icon: LucideIcon; detail?: string }[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * Switches between the lists of a page, as the first thing over its colored top ("Pedidos" and "Agendados"). Each is a
 * card with an icon and what is in it: the chosen one is white and raised, the others lie flat in lilac. With three of
 * them ("Trabalho") the icon goes above the words.
 */
export function TabCards<T extends string>({ tabs, value, onChange }: TabCardsProps<T>) {
  const { width } = useWindowDimensions();
  // The smallest phones only have room for the words; the usual ones, for a smaller icon.
  const stacked = tabs.length > 2;
  const small = width < 350;
  const circle = stacked ? 36 : small ? 0 : width < 400 ? 34 : 40;
  // The size at which "Orçamentos" fits in a third of the screen.
  const labelStyle = stacked ? { fontSize: small ? 11.5 : 14.5, lineHeight: 20 } : undefined;
  return (
    <View style={{ flexDirection: 'row', gap: !stacked ? 10 : small ? 6 : 8 }}>
      {tabs.map(({ value: tab, label, icon: Icon, detail }) => {
        const selected = tab === value;
        const flat = selected ? 0 : shadowOffset;
        return (
          <Pressable
            key={tab}
            onPress={() => onChange(tab)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={detail ? `${label}, ${detail}` : label}
            // Without the shadow, the flat card takes its room, so both end on the same line.
            style={({ pressed }) => ({ flex: 1, marginTop: flat, marginRight: flat, opacity: pressed && !selected ? 0.8 : 1 })}
          >
            <Sticker
              outlined
              shadow={selected}
              color={selected ? colors.white : colors.purpleLight}
              contentStyle={
                stacked
                  ? { alignItems: 'center', gap: 4, paddingVertical: 10, paddingHorizontal: small ? 1 : 3 }
                  : { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingLeft: 10, paddingRight: 6 }
              }
            >
              {circle > 0 && (
                <View
                  style={{
                    width: circle,
                    height: circle,
                    borderRadius: circle / 2,
                    borderWidth: 2,
                    borderColor: colors.ink,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? colors.yellow : colors.white,
                  }}
                >
                  <Icon size={circle / 2} color={colors.ink} strokeWidth={2.3} />
                </View>
              )}
              <View style={stacked ? { alignSelf: 'stretch' } : { flex: 1 }}>
                <AppText variant="label" center={stacked} color={colors.ink} {...ONE_LINE} style={labelStyle}>
                  {label}
                </AppText>
                <AppText
                  variant="small"
                  center={stacked}
                  color={selected ? colors.muted : colors.ink}
                  {...ONE_LINE}
                  style={{ fontSize: stacked && small ? 11.5 : 12.5, lineHeight: 17 }}
                >
                  {detail ?? ' '}
                </AppText>
              </View>
            </Sticker>
          </Pressable>
        );
      })}
    </View>
  );
}
