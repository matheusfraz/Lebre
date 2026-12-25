import { URGENT_ORDER_HOURS } from '@lebre/shared';
import { Zap } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { directDeadline } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

interface UrgentSwitchProps {
  value: boolean;
  onChange: (urgent: boolean) => void;
  /** The client already has an urgent order: only one at a time. */
  blocked?: boolean;
  /** Sent to one professional: the time they have to answer is shorter. */
  direct?: boolean;
}

/** "É urgente", off unless the client turns it on, saying what it asks from the professional. */
export function UrgentSwitch({ value, onChange, blocked, direct }: UrgentSwitchProps) {
  return (
    <Sticker shadow={false} color={value ? colors.yellowSoft : colors.white}>
      <Pressable
        onPress={() => onChange(!value)}
        disabled={blocked}
        accessibilityRole="switch"
        accessibilityLabel="É urgente"
        accessibilityState={{ checked: value, disabled: !!blocked }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}
      >
        <Zap size={24} color={colors.ink} fill={value ? colors.yellow : colors.white} strokeWidth={2.5} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="h3">É urgente</AppText>
          <AppText variant="small" color={colors.muted}>
            {blocked
              ? 'Você já tem um pedido urgente. Só dá para ter um por vez.'
              : `O profissional precisa começar em até ${URGENT_ORDER_HOURS} horas${direct ? ` e tem ${directDeadline(true)} para responder` : ''}.`}
          </AppText>
        </View>
        <View
          style={{
            width: 54,
            height: 32,
            borderRadius: radius.pill,
            borderWidth: 2.5,
            borderColor: colors.ink,
            backgroundColor: value ? colors.purple : colors.gridLine,
            justifyContent: 'center',
            alignItems: value ? 'flex-end' : 'flex-start',
            paddingHorizontal: 3,
            opacity: blocked ? 0.5 : 1,
          }}
        >
          <View
            style={{ width: 21, height: 21, borderRadius: 11, borderWidth: 2.5, borderColor: colors.ink, backgroundColor: colors.white }}
          />
        </View>
      </Pressable>
    </Sticker>
  );
}
