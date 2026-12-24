import type { BillingMethod } from '@lebre/shared';
import { CreditCard, QrCode, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { colors, spacing } from '@/theme';

const OPTIONS: { method: BillingMethod; icon: LucideIcon; title: string; detail: string }[] = [
  { method: 'CARD', icon: CreditCard, title: 'Cartão', detail: 'Cobra sozinho todo mês' },
  { method: 'PIX', icon: QrCode, title: 'Pix', detail: 'Você paga um código por mês' },
];

/** "Como você quer pagar?": card or Pix, side by side. */
export function MethodPicker({ value, onChange }: { value: BillingMethod; onChange: (method: BillingMethod) => void }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText style={{ fontWeight: '800' }}>Como você quer pagar?</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.md }} accessibilityRole="radiogroup">
        {OPTIONS.map(({ method, icon: Icon, title, detail }) => {
          const selected = value === method;
          return (
            <Pressable
              key={method}
              onPress={() => onChange(method)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${title}. ${detail}`}
              style={{ flex: 1 }}
            >
              <Sticker color={selected ? colors.yellow : colors.white} contentStyle={{ padding: spacing.md, gap: 2, minHeight: 104 }}>
                <Icon size={24} color={colors.ink} strokeWidth={2.5} />
                <AppText variant="h3">{title}</AppText>
                <AppText variant="small" color={selected ? colors.ink : colors.muted}>
                  {detail}
                </AppText>
              </Sticker>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
