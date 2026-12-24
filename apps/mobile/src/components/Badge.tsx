import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { colors, radius } from '@/theme';
import { FittedText } from './FittedText';

interface BadgeProps {
  label: string;
  color?: string;
  textColor?: string;
  dotColor?: string;
  uppercase?: boolean;
  icon?: LucideIcon;
}

/** Small outlined pill: "Disponível agora", "CHEGADA EM ATÉ 1H", order status. */
export function Badge({ label, color = colors.yellow, textColor = colors.ink, dotColor, uppercase, icon: Icon }: BadgeProps) {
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
      {Icon && <Icon size={14} color={textColor} strokeWidth={3} />}
      {dotColor && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />}
      <FittedText variant={uppercase ? 'caption' : 'small'} color={textColor} style={{ fontWeight: '800', textAlign: 'center' }}>
        {uppercase ? label.toUpperCase() : label}
      </FittedText>
    </View>
  );
}
