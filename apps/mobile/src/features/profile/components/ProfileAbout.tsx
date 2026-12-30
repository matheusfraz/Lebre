import { Quote } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, FittedText, Sticker } from '@/components';
import { border, colors, radius, spacing } from '@/theme';

/** Part of the label above the card. */
const LABEL_RISE = 16;

/** What a professional says about their work, under a label on the edge of the card. `children` stands in while there is nothing written. */
export function ProfileAbout({ description, children }: { description: string | null | undefined; children?: ReactNode }) {
  if (!description && !children) return null;
  return (
    <View style={{ paddingTop: LABEL_RISE, marginTop: 4 }}>
      {description ? (
        <Sticker shadow={false} color={colors.yellowSoft} contentStyle={{ padding: 18, paddingTop: 28 }}>
          <AppText>{description}</AppText>
        </Sticker>
      ) : (
        children
      )}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 18,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 13,
          paddingVertical: spacing.xs,
          borderRadius: radius.pill,
          borderWidth: border.width,
          borderColor: border.color,
          backgroundColor: colors.yellow,
        }}
      >
        <Quote size={14} color={colors.ink} fill={colors.ink} />
        <FittedText variant="label" accessibilityRole="header" maxFontSizeMultiplier={1.3}>
          Sobre mim
        </FittedText>
      </View>
    </View>
  );
}
