import { CalendarCheck, MessageCircle, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, FittedText } from '@/components';
import { border, colors, spacing } from '@/theme';

export type ChatTab = 'messages' | 'services';

interface ChatTabsProps {
  value: ChatTab;
  onChange: (tab: ChatTab) => void;
  /** How many services the two have had. */
  services: number;
}

/** "Mensagens" and "Serviços", in the purple top of a chat. */
export function ChatTabs({ value, onChange, services }: ChatTabsProps) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Tab icon={MessageCircle} label="Mensagens" on={value === 'messages'} onPress={() => onChange('messages')} />
      <Tab icon={CalendarCheck} label="Serviços" count={services} on={value === 'services'} onPress={() => onChange('services')} />
    </View>
  );
}

interface TabProps {
  icon: LucideIcon;
  label: string;
  count?: number;
  on: boolean;
  onPress: () => void;
}

function Tab({ icon: Icon, label, count = 0, on, onPress }: TabProps) {
  const color = on ? colors.ink : colors.white;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        borderRadius: 14,
        borderWidth: border.width,
        borderColor: border.color,
        backgroundColor: on ? colors.yellow : colors.purpleDark,
        opacity: pressed && !on ? 0.8 : 1,
      })}
    >
      <Icon size={18} color={color} strokeWidth={2.5} />
      <FittedText variant="label" color={color} maxFontSizeMultiplier={1.15}>
        {label}
      </FittedText>
      {count > 0 && (
        <View
          style={{
            minWidth: 21,
            height: 21,
            paddingHorizontal: 5,
            borderRadius: 11,
            backgroundColor: colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText color={colors.ink} maxFontSizeMultiplier={1} style={{ fontSize: 12.5, lineHeight: 17, fontWeight: '800' }}>
            {count > 99 ? '99+' : count}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}
