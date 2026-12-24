import type { Category } from '@lebre/shared';
import { BadgeCheck, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, Avatar, FittedText, Sticker } from '@/components';
import { categoryStyle, colors, radius, spacing } from '@/theme';

interface ProfileHeroProps {
  name: string | null;
  photoUrl: string | null;
  /** City of the main address, or "Atende em …" with the one a professional serves. Never the street. */
  city: string | null;
  verified?: boolean;
  /** Small badges under the city ("Profissional", "Disponível", "Cliente"). */
  badges: ReactNode;
  /** Categories a professional serves (1 to 3), splitting the bottom line of the card equally. */
  categories?: Pick<Category, 'id' | 'name' | 'slug'>[];
}

function InfoLine({ icon: Icon, text }: { icon: typeof MapPin; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon size={15} color={colors.purpleSoft} strokeWidth={2.5} />
      <FittedText variant="small" color={colors.purpleSoft} style={{ fontWeight: '700' }}>
        {text}
      </FittedText>
    </View>
  );
}

/**
 * A category as a tile that shares the line equally with the others (a professional has 1 to 3).
 * Alone or in pairs the icon sits beside the name; three to a line, above it, so long names still fit.
 */
function CategoryTile({ category, stacked }: { category: Pick<Category, 'name' | 'slug'>; stacked: boolean }) {
  const { icon: Icon, color } = categoryStyle(category.slug);
  return (
    <View
      style={{
        flex: 1,
        flexDirection: stacked ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: stacked ? 6 : spacing.sm,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: colors.purpleDark,
      }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: radius.sm,
          borderWidth: 2,
          borderColor: colors.ink,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={17} color={colors.ink} strokeWidth={2.5} />
      </View>
      <AppText variant="small" color={colors.white} center={stacked} numberOfLines={2} style={{ fontWeight: '800', flexShrink: 1 }}>
        {category.name}
      </AppText>
    </View>
  );
}

/**
 * Top card of the profile of someone else (professional or client; mine is `MyProfileCard`): photo on the left, name, city and badges beside it,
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
            {verified && (
              <BadgeCheck size={22} color={colors.ink} fill={colors.yellow} strokeWidth={2} accessibilityLabel="Documentos verificados" />
            )}
          </View>
          {city && <InfoLine icon={MapPin} text={city} />}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>{badges}</View>
        </View>
      </View>

      {categories.length > 0 && (
        <View style={{ flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 2, borderColor: colors.purpleDark }}>
          {categories.map((c) => (
            <CategoryTile key={c.slug} category={c} stacked={categories.length >= 3} />
          ))}
        </View>
      )}
    </Sticker>
  );
}
