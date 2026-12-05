import { View } from 'react-native';
import { colors, radius } from '@/theme';
import { AppText } from './AppText';

interface BadgeProps {
  label: string;
  color?: string;
  textColor?: string;
  dotColor?: string;
  uppercase?: boolean;
}

/** Small outlined pill: "Disponível agora", "CHEGADA EM ATÉ 1H", order status. */
export function Badge({ label, color = colors.yellow, textColor = colors.ink, dotColor, uppercase }: BadgeProps) {
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: color,
        borderWidth: 2,
        borderColor: colors.ink,
        borderRadius: radius.pill,
        paddingHorizontal: 12,
        paddingVertical: 4,
      }}
    >
      {dotColor && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />}
      <AppText variant={uppercase ? 'caption' : 'small'} color={textColor} style={{ fontWeight: '800' }}>
        {uppercase ? label.toUpperCase() : label}
      </AppText>
    </View>
  );
}
