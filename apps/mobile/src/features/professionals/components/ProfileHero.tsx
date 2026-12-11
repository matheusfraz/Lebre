import type { Category } from '@lebre/shared';
import { BadgeCheck, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, Avatar, Sticker } from '@/components';
import { categoryStyle, colors, radius, spacing } from '@/theme';

interface ProfileHeroProps {
  name: string | null;
  photoUrl: string | null;
  /** City of the main address (or the one a professional serves). Never the street. */
  city: string | null;
  verified?: boolean;
  /** Small badges under the city ("Profissional", "Disponível", "Cliente"). */
  badges: ReactNode;
  /** Categories a professional serves, as chips at the bottom of the card. */
  categories?: Pick<Category, 'id' | 'name' | 'slug'>[];
}

/** A category as a chip: its colored icon tile and its name. */
function CategoryChip({ category }: { category: Pick<Category, 'name' | 'slug'> }) {
  const { icon: Icon, color } = categoryStyle(category.slug);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: spacing.md, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.purpleDark }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.ink, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={15} color={colors.ink} strokeWidth={2.5} />
      </View>
      <AppText variant="small" color={colors.white} style={{ fontWeight: '800' }}>
        {category.name}
      </AppText>
    </View>
  );
}

/**
 * Top card of a profile (professional or client): photo on the left, name, city and badges beside it,
 * and the categories underneath when there are any. Compact, so the ratings show without scrolling.
 */
export function ProfileHero({ name, photoUrl, city, verified, badges, categories = [] }: ProfileHeroProps) {
  return (
    <Sticker color={colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <Avatar name={name} photoUrl={photoUrl} size={84} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText variant="h2" color={colors.white} numberOfLines={2} style={{ flexShrink: 1 }}>
              {name ?? 'Usuário do Lebre'}
            </AppText>
            {verified && <BadgeCheck size={22} color={colors.ink} fill={colors.yellow} strokeWidth={2} accessibilityLabel="Documentos verificados" />}
          </View>
          {city && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MapPin size={15} color={colors.purpleSoft} strokeWidth={2.5} />
              <AppText variant="small" color={colors.purpleSoft} style={{ fontWeight: '700' }}>
                {city}
              </AppText>
            </View>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>{badges}</View>
        </View>
      </View>

      {categories.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 2, borderColor: colors.purpleDark }}>
          {categories.map((c) => (
            <CategoryChip key={c.slug} category={c} />
          ))}
        </View>
      )}
    </Sticker>
  );
}
