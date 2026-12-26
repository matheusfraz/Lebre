import { Pressable, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { FittedText } from './FittedText';

interface SectionTabsProps<T extends string> {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}

function Count({ value }: { value: number }) {
  return (
    <View
      style={{
        minWidth: 22,
        height: 22,
        paddingHorizontal: 5,
        borderRadius: 11,
        backgroundColor: colors.yellow,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText variant="caption" style={{ fontWeight: '800', letterSpacing: 0 }}>
        {value}
      </AppText>
    </View>
  );
}

/** Switches between the lists of a section, under something else ("Novos", "Orçamentos" and "Agenda"). At the top of a page, `TabCards`. */
export function SectionTabs<T extends string>({ tabs, value, onChange }: SectionTabsProps<T>) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.xl - 4, borderBottomWidth: 2, borderColor: colors.gridLine }}>
      {tabs.map((tab) => {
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
              height: 40,
              marginBottom: -2,
              borderBottomWidth: 4,
              borderColor: selected ? colors.purple : 'transparent',
            }}
          >
            <FittedText variant="label" color={selected ? colors.ink : colors.muted}>
              {tab.label}
            </FittedText>
            {!!tab.count && <Count value={tab.count} />}
          </Pressable>
        );
      })}
    </View>
  );
}
