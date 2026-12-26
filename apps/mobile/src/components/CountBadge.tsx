import { View } from 'react-native';
import { colors } from '@/theme';
import { AppText } from './AppText';

/** How many are waiting, on the corner of an icon. */
export function CountBadge({ count }: { count: number | string }) {
  return (
    <View
      style={{
        position: 'absolute',
        top: -8,
        right: -10,
        minWidth: 19,
        height: 19,
        paddingHorizontal: 4,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.category.coral,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText style={{ fontSize: 10, lineHeight: 13, fontWeight: '900' }}>{typeof count === 'number' && count > 9 ? '9+' : count}</AppText>
    </View>
  );
}
