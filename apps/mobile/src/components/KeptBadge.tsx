import { ShieldCheck } from 'lucide-react-native';
import { View } from 'react-native';
import { colors, radius } from '@/theme';
import { AppText } from './AppText';
import { FittedText } from './FittedText';

/** From here on the pill is green. Below it, only the number speaks. */
const GOOD_PERCENT = 90;

interface KeptBadgeProps {
  percent?: number | null;
  /** A line of text instead of a pill, for a card that already has a lot in it. */
  plain?: boolean;
}

/** "96% dos serviços cumpridos", of a professional or a client. Nothing below 5 services, when the API sends no number. */
export function KeptBadge({ percent, plain }: KeptBadgeProps) {
  if (percent == null) return null;
  if (plain)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <ShieldCheck size={17} color={colors.ink} strokeWidth={2.3} />
        <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
          <AppText variant="small" style={{ fontWeight: '700' }}>
            {percent}%
          </AppText>{' '}
          dos serviços cumpridos
        </AppText>
      </View>
    );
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
