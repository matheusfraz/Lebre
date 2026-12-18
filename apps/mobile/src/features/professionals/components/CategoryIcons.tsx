import type { Category } from '@lebre/shared';
import { View } from 'react-native';
import { AppText, Sticker } from '@/components';
import { categoryStyle, colors, radius, spacing } from '@/theme';

interface CategoryIconsProps {
  categories: Pick<Category, 'id' | 'name' | 'slug'>[];
  size?: number;
  labelColor?: string;
  center?: boolean;
  /** One line of small icons without names; past this many, a "+N" closes the line. */
  max?: number;
}

/** One icon for each category a professional serves, with its name underneath. */
export function CategoryIcons({ categories, size = 44, labelColor = colors.ink, center, max }: CategoryIconsProps) {
  if (max !== undefined) {
    const shown = categories.slice(0, max);
    const rest = categories.length - shown.length;
    return (
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
        accessible
        accessibilityLabel={categories.map((c) => c.name).join(', ')}
      >
        {shown.map((c) => {
          const { icon: Icon, color } = categoryStyle(c.slug);
          return (
            <View
              key={c.id}
              style={{
                width: size,
                height: size,
                borderRadius: radius.sm,
                borderWidth: 2,
                borderColor: colors.ink,
                backgroundColor: color,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon size={size * 0.55} color={colors.ink} strokeWidth={2.5} />
            </View>
          );
        })}
        {rest > 0 && (
          <AppText variant="small" style={{ fontWeight: '800', marginLeft: 2 }}>
            +{rest}
          </AppText>
        )}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, justifyContent: center ? 'center' : 'flex-start' }}>
      {categories.map((c) => {
        const { icon: Icon, color } = categoryStyle(c.slug);
        return (
          <View key={c.id} style={{ alignItems: 'center', gap: 4, maxWidth: size + 32 }} accessible accessibilityLabel={c.name}>
            <Sticker
              color={color}
              rounded={radius.sm}
              contentStyle={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon size={size * 0.5} color={colors.ink} strokeWidth={2.5} />
            </Sticker>
            <AppText variant="small" color={labelColor} center numberOfLines={1} style={{ fontWeight: '700' }}>
              {c.name}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}
