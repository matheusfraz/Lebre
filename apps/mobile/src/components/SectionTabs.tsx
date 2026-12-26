import { Pressable, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { AppText } from './AppText';
import { FittedText } from './FittedText';
import { Sticker } from './Sticker';

interface SectionTabsProps<T extends string> {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  /** `card`: the first thing of a page, over its colored top, in the yellow and black of "Fazer um pedido". `line`: under something else. */
  look?: 'card' | 'line';
}

function Count({ value, onYellow }: { value: number; onYellow: boolean }) {
  return (
    <View
      style={{
        minWidth: 22,
        height: 22,
        paddingHorizontal: 5,
        borderRadius: 11,
        backgroundColor: onYellow ? colors.ink : colors.yellow,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText variant="caption" color={onYellow ? colors.yellow : colors.ink} style={{ fontWeight: '800', letterSpacing: 0 }}>
        {value}
      </AppText>
    </View>
  );
}

/** Switches between the lists of a page ("Pedidos" and "Agendados"; "Novos", "Orçamentos" and "Agenda"). */
export function SectionTabs<T extends string>({ tabs, value, onChange, look = 'card' }: SectionTabsProps<T>) {
  const card = look === 'card';
  const items = tabs.map((tab) => {
    const selected = tab.value === value;
    return (
      <Pressable
        key={tab.value}
        onPress={() => onChange(tab.value)}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={tab.count ? `${tab.label}, ${tab.count}` : tab.label}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          ...(card
            ? { flex: 1, height: 44, borderRadius: radius.md - 2, backgroundColor: selected ? colors.ink : 'transparent' }
            : { height: 40, marginBottom: -2, borderBottomWidth: 4, borderColor: selected ? colors.purple : 'transparent' }),
        }}
      >
        <FittedText variant="label" color={card ? (selected ? colors.yellow : colors.ink) : selected ? colors.ink : colors.muted}>
          {tab.label}
        </FittedText>
        {!!tab.count && <Count value={tab.count} onYellow={card && !selected} />}
      </Pressable>
    );
  });
  if (card)
    return (
      <Sticker color={colors.yellow} contentStyle={{ flexDirection: 'row', gap: 4, padding: 5 }}>
        {items}
      </Sticker>
    );
  return <View style={{ flexDirection: 'row', gap: spacing.xl - 4, borderBottomWidth: 2, borderColor: colors.gridLine }}>{items}</View>;
}
