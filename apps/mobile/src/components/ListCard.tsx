import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, type ComponentProps, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { AppText } from './AppText';
import { FittedText } from './FittedText';
import { Sticker } from './Sticker';

/** Rows that belong together in one card, split by thin rules, instead of one card for each. `top`: a colored line with their title. */
export function ListCard({
  children,
  shadow = false,
  top,
}: {
  children: ReactNode;
  shadow?: boolean;
  top?: ComponentProps<typeof Sticker>['top'];
}) {
  return (
    <Sticker shadow={shadow} top={top}>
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
  detail: string;
  /** A line in bold under the detail, which then takes one line: for whom, where, when. */
  note?: string;
  /** Where it stands, in bold: a dot in the color of the status, or its icon. */
  status?: { label: string; color: string; icon?: LucideIcon };
  /** The ending of something that is over, in a pill under the detail, which then takes one line. */
  tag?: { label: string; color: string; icon?: LucideIcon };
  /** Beside the title, e.g. a price. */
  value?: string;
  onPress: () => void;
}

/** A line of a `ListCard`: tile, title with up to two lines of detail, and the status. */
export function ListRow({ left, title, detail, note, status, tag, value, onPress }: ListRowProps) {
  const StatusIcon = status?.icon;
  const TagIcon = tag?.icon;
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
        <AppText variant="small" color={colors.muted} numberOfLines={tag || note ? 1 : 2}>
          {detail}
        </AppText>
        {note && (
          <AppText variant="small" numberOfLines={1} style={{ fontWeight: '700' }}>
            {note}
          </AppText>
        )}
        {tag && (
          <View
            style={{
              alignSelf: 'flex-start',
              marginTop: 3,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 9,
              paddingVertical: 3,
              borderRadius: radius.pill,
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: tag.color,
            }}
          >
            {TagIcon && <TagIcon size={13} color={colors.ink} strokeWidth={2.75} />}
            <FittedText variant="small" color={colors.ink} style={{ fontSize: 12.5, lineHeight: 17, fontWeight: '700' }}>
              {tag.label}
            </FittedText>
          </View>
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
            <AppText variant="small" numberOfLines={2} style={{ flex: 1, fontWeight: note ? undefined : '700' }}>
              {status.label}
            </AppText>
          </View>
        )}
      </View>
      <ChevronRight size={20} color={colors.ink} strokeWidth={2.5} />
    </Pressable>
  );
}
