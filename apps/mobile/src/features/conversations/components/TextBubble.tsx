import type { Message } from '@lebre/shared';
import { Image } from 'expo-image';
import { View } from 'react-native';
import { AppText } from '@/components';
import { formatTime } from '@/lib/format';
import { colors, radius } from '@/theme';

/** What one of the two wrote: mine in purple on the right, theirs in white on the left. */
export function TextBubble({ message: m, mine }: { message: Message; mine: boolean }) {
  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '80%',
        backgroundColor: mine ? colors.purple : colors.white,
        borderWidth: 2,
        borderColor: colors.ink,
        borderRadius: radius.lg,
        borderBottomRightRadius: mine ? 6 : radius.lg,
        borderBottomLeftRadius: mine ? radius.lg : 6,
        paddingTop: 9,
        paddingBottom: 7,
        paddingHorizontal: 13,
        gap: 1,
      }}
    >
      {m.photoUrl && <Image source={{ uri: m.photoUrl }} style={{ width: 200, height: 200, borderRadius: radius.md, marginBottom: 4 }} />}
      {m.text && <AppText color={mine ? colors.white : colors.text}>{m.text}</AppText>}
      <AppText
        variant="caption"
        color={mine ? colors.purpleSoft : colors.muted}
        style={{ alignSelf: 'flex-end', fontWeight: '500', letterSpacing: 0 }}
      >
        {formatTime(m.createdAt)}
      </AppText>
    </View>
  );
}
