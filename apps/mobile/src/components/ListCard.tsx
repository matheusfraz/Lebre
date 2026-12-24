import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Sticker } from './Sticker';

/** Rows that belong together in one card, split by thin rules, instead of one card for each. */
export function ListCard({ children, shadow = false }: { children: ReactNode; shadow?: boolean }) {
  return (
    <Sticker shadow={shadow}>
      {Children.toArray(children).map((row, i) => (
        <View key={i} style={{ borderTopWidth: i ? 2 : 0, borderColor: colors.purpleSoft }}>
          {row}
        </View>
      ))}
    </Sticker>
  );
}

interface ListRowProps {
  /** Icon tile or photo at the start. */
  left: ReactNode;
  title: string;
  detail?: string;
  /** Where it stands, in bold: a dot in the color of the status, or its icon. */
  status?: { label: string; color: string; icon?: LucideIcon };
  /** Under the status, such as the time left to answer. */
  note?: string;
  /** Beside the title, e.g. a price. */
  value?: string;
  onPress: () => void;
}

/** A line of a `ListCard`: tile, title with up to two lines of detail, and the status. */
export function ListRow({ left, title, detail, status, note, value, onPress }: ListRowProps) {
  const StatusIcon = status?.icon;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: 14,
        paddingHorizontal: spacing.lg,
        backgroundColor: pressed ? colors.lavender : 'transparent',
      })}
    >
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }}>
            {title}
          </AppText>
          {value && <AppText variant="h3">{value}</AppText>}
        </View>
        {detail && (
          <AppText variant="small" color={colors.muted} numberOfLines={2}>
            {detail}
          </AppText>
        )}
        {status && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {StatusIcon ? (
              <StatusIcon size={15} color={colors.ink} fill={status.color} strokeWidth={2.5} />
            ) : (
              <View
                style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.ink, backgroundColor: status.color }}
              />
            )}
            <AppText variant="small" numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>
              {status.label}
            </AppText>
          </View>
        )}
        {note && (
          <AppText variant="small" color={colors.muted}>
            {note}
          </AppText>
        )}
      </View>
      <ChevronRight size={20} color={colors.subtle} strokeWidth={2.5} />
    </Pressable>
  );
}
