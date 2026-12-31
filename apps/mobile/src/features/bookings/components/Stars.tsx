import { Star } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { colors } from '@/theme';

interface StarsProps {
  size: number;
  value?: number;
  /** Left out for a grade already given. */
  onPress?: (stars: number) => void;
}

/** Five stars: a grade already given, or the ones to tap. */
export function Stars({ size, value = 0, onPress }: StarsProps) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, justifyContent: onPress ? 'space-around' : 'flex-start' }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const star = (
          <Star
            size={size}
            color={n <= value ? colors.star : colors.control}
            fill={n <= value ? colors.star : colors.white}
            strokeWidth={2}
          />
        );
        return onPress ? (
          <Pressable
            key={n}
            onPress={() => onPress(n)}
            accessibilityRole="button"
            accessibilityLabel={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`}
            hitSlop={3}
          >
            {star}
          </Pressable>
        ) : (
          <View key={n}>{star}</View>
        );
      })}
    </View>
  );
}
