import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components';
import { colors, radius, spacing } from '@/theme';

interface NoteProps {
  title: string;
  icon?: LucideIcon;
  text: string;
  /** A button under the text. */
  children?: ReactNode;
}

/** Something to know, in a yellow box inside the card of the service. */
export function Note({ title, icon: Icon, text, children }: NoteProps) {
  return (
    <View style={{ borderRadius: radius.md, backgroundColor: colors.yellowSoft, padding: spacing.md, gap: spacing.md }}>
      <View style={{ gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {Icon && <Icon size={20} color={colors.ink} strokeWidth={2.5} />}
          <AppText variant="h3" style={{ flex: 1 }}>
            {title}
          </AppText>
        </View>
        <AppText variant="small">{text}</AppText>
      </View>
      {children}
    </View>
  );
}
