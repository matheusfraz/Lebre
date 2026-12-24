import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, IconTile } from '@/components';
import { colors, spacing } from '@/theme';

interface AccountRowProps {
  icon: LucideIcon;
  label: string;
  detail?: string;
  onPress: () => void;
  tint?: string;
}

/** A line of the account list, inside a `ListCard`. */
export function AccountRow({ icon, label, detail, onPress, tint }: AccountRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
        backgroundColor: pressed ? colors.lavender : 'transparent',
      })}
    >
      <IconTile icon={icon} color={tint} size={40} />
      <View style={{ flex: 1 }}>
        <AppText variant="h3">{label}</AppText>
        {detail && (
          <AppText variant="small" color={colors.muted}>
            {detail}
          </AppText>
        )}
      </View>
      <ChevronRight size={20} color={colors.subtle} strokeWidth={2.5} />
    </Pressable>
  );
}
