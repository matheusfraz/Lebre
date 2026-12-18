import { Briefcase, Home, MapPin } from 'lucide-react-native';
import { View } from 'react-native';
import { colors, radius } from '@/theme';

/** The classification as an icon: a house for "Casa", a briefcase for "Trabalho", a pin otherwise. */
export function AddressIcon({ label, selected }: { label: string | null; selected?: boolean }) {
  const Icon = label === 'Casa' ? Home : label === 'Trabalho' ? Briefcase : MapPin;
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.sm,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: selected ? colors.yellow : colors.lavender,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={20} color={colors.ink} strokeWidth={2.5} />
    </View>
  );
}
