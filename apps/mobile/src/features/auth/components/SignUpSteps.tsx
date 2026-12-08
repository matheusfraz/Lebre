import { View } from 'react-native';
import { AppText } from '@/components';
import { colors, spacing } from '@/theme';

const STEPS = ['Celular', 'Seus dados', 'Endereço'];

/** Where a new account is in the sign-up: the phone (SMS) is step 1, then name and e-mail, then the address. */
export function SignUpSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
        {STEPS.map((step, i) => (
          <View
            key={step}
            style={{
              flex: 1,
              height: 10,
              borderRadius: 5,
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: i < current ? (i === current - 1 ? colors.yellow : colors.purple) : colors.white,
            }}
          />
        ))}
      </View>
      <AppText variant="small" color={colors.muted}>
        Passo {current} de {STEPS.length} · {STEPS[current - 1]}
      </AppText>
    </View>
  );
}
