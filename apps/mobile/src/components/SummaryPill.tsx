import { View } from 'react-native';
import { colors, radius } from '@/theme';
import { FittedText } from './FittedText';

/** A white pill with a colored dot, for the lines under the title of a page: "2 com orçamento", "Disponível". */
export function SummaryPill({ label, color }: { label: string; color: string }) {
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        minHeight: 28,
        paddingLeft: 8,
        paddingRight: 11,
        borderRadius: radius.pill,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.white,
      }}
    >
      <View style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.ink, backgroundColor: color }} />
      <FittedText variant="small" color={colors.ink} maxFontSizeMultiplier={1.15} style={{ fontWeight: '700' }}>
        {label}
      </FittedText>
    </View>
  );
}
