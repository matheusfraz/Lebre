import { View } from 'react-native';
import { colors } from '@/theme';
import { AppText } from './AppText';

/** How many are waiting, on the corner of an icon. */
export function CountBadge({ count, size = 19 }: { count: number | string; size?: number }) {
  return (
    <View
      style={{
        position: 'absolute',
        top: -8,
        right: -10,
        minWidth: size,
        height: size,
        paddingHorizontal: 4,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.category.coral,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText style={{ fontSize: Math.round(size * 0.54), lineHeight: Math.round(size * 0.68), fontWeight: '900' }}>
        {typeof count === 'number' && count > 9 ? '9+' : count}
      </AppText>
    </View>
  );
}
