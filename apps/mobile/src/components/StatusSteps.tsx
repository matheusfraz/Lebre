import { View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';

interface StatusStepsProps {
  steps: string[];
  /** Index of the current step; earlier steps are done. */
  current: number;
}

/** Segmented progress bar with labels (Confirmado · Em serviço · Concluído). */
export function StatusSteps({ steps, current }: StatusStepsProps) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <View key={label} style={{ flex: 1, gap: 6 }}>
            <View
              style={{
                height: 14,
                borderRadius: 7,
                borderWidth: 2,
                borderColor: colors.ink,
                backgroundColor: done ? colors.purple : active ? colors.yellow : colors.white,
              }}
            />
            <AppText
              variant="small"
              numberOfLines={1}
              adjustsFontSizeToFit
              color={done || active ? colors.text : colors.subtle}
              style={{ fontSize: 13, fontWeight: active ? '800' : '500' }}
            >
              {label}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}
