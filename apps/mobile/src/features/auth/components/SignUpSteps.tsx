import { View } from 'react-native';
import { AppText } from '@/components';
import { signUpType } from '@/lib/sign-up-type';
import { colors, spacing } from '@/theme';

const STEPS = ['E-mail', 'Seus dados', 'Endereço'];
const PROFESSIONAL_STEPS = [...STEPS, 'Seu trabalho'];

/**
 * Where a new account is in the sign-up: the e-mail code is step 1, then name and phone, then the address. Who signs up
 * as a professional has one more, the professional profile.
 */
export function SignUpSteps({ current }: { current: 1 | 2 | 3 | 4 }) {
  const steps = current === 4 || signUpType.get() === 'professional' ? PROFESSIONAL_STEPS : STEPS;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
        {steps.map((step, i) => (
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
        Passo {current} de {steps.length} · {steps[current - 1]}
      </AppText>
    </View>
  );
}
