import { View } from 'react-native';
import { AppText } from '@/components';
import { border, colors, spacing } from '@/theme';
import { shortDate } from '../dates';

/** Days before the first charge that the app warns the professional (same as TRIAL_WARNING_DAYS in the API). */
const WARNING_DAYS = 7;

/** Hoje R$ 0,00 → aviso → primeira cobrança: what happens and when, at a glance. */
export function ChargeTimeline({ trialEndsAt, price }: { trialEndsAt: string; price: number | null }) {
  const steps = [
    { title: 'Hoje', detail: 'R$ 0,00', active: true },
    { title: shortDate(trialEndsAt, -WARNING_DAYS), detail: 'avisamos você', active: false },
    { title: shortDate(trialEndsAt), detail: price ? `R$ ${price},00` : 'primeira cobrança', active: false },
  ];
  return (
    <View
      style={{ flexDirection: 'row' }}
      accessible
      accessibilityLabel={`Hoje nada é cobrado. Avisamos você em ${steps[1].title}. Primeira cobrança em ${steps[2].title}.`}
    >
      {steps.map((step, i) => (
        <View key={step.title} style={{ flex: 1, alignItems: 'center' }}>
          {i < steps.length - 1 && (
            <View style={{ position: 'absolute', top: 6, left: '50%', width: '100%', height: border.width, backgroundColor: colors.ink }} />
          )}
          <View
            style={{
              width: 15,
              height: 15,
              borderRadius: 8,
              borderWidth: border.width,
              borderColor: colors.ink,
              backgroundColor: step.active ? colors.yellow : colors.white,
            }}
          />
          <AppText variant="small" style={{ fontWeight: '900', marginTop: spacing.xs }}>
            {step.title}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {step.detail}
          </AppText>
        </View>
      ))}
    </View>
  );
}
