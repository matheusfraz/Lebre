import { ShieldCheck } from 'lucide-react-native';
import { View } from 'react-native';
import { colors, radius } from '@/theme';
import { FittedText } from './FittedText';

/** From here on the pill is green. Below it, only the number speaks. */
const GOOD_PERCENT = 90;

/** "96% dos serviços cumpridos", of a professional or a client. Nothing below 5 services, when the API sends no number. */
export function KeptBadge({ percent }: { percent?: number | null }) {
  if (percent == null) return null;
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 11,
        paddingVertical: 4,
        borderRadius: radius.pill,
        backgroundColor: percent >= GOOD_PERCENT ? colors.successSoft : colors.purpleSoft,
      }}
    >
      <ShieldCheck size={15} color={colors.ink} strokeWidth={2.3} />
      <FittedText variant="small" color={colors.ink} style={{ fontWeight: '700' }}>
        {`${percent}% dos serviços cumpridos`}
      </FittedText>
    </View>
  );
}
