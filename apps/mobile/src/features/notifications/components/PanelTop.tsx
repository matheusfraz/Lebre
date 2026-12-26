import { Bell, X } from 'lucide-react-native';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, CountBadge, GridBackground, IconButton, Sticker } from '@/components';
import { border, colors, pageStyles, spacing } from '@/theme';

const BELL = 50;

/** Top of the panel: the yellow bell with how many are new, over the purple of the home screen. */
export function PanelTop({ unread, onClose }: { unread: number; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // The narrowest phones (iPhone SE) need smaller letters for the whole word.
  const narrow = useWindowDimensions().width < 350;
  return (
    <View style={{ borderBottomWidth: border.width, borderColor: border.color, overflow: 'hidden' }}>
      <GridBackground color={pageStyles.home.color} line={pageStyles.home.gridLine} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: narrow ? spacing.sm : spacing.md,
          paddingTop: insets.top + spacing.md,
          paddingBottom: spacing.lg,
          paddingHorizontal: spacing.lg,
        }}
      >
        <View>
          <Sticker
            color={colors.yellow}
            rounded={BELL / 2}
            contentStyle={{ width: BELL, height: BELL, alignItems: 'center', justifyContent: 'center' }}
          >
            <Bell size={25} color={colors.ink} strokeWidth={2.5} />
          </Sticker>
          {unread > 0 && <CountBadge count={unread} size={24} />}
        </View>
        <AppText
          variant="h2"
          color={colors.white}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ flex: 1, fontSize: narrow ? 19 : 25, lineHeight: 31 }}
        >
          Notificações
        </AppText>
        <IconButton icon={X} size={42} label="Fechar" onPress={onClose} />
      </View>
    </View>
  );
}
