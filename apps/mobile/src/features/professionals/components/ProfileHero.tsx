import type { Category } from '@lebre/shared';
import { BadgeCheck, Camera, MapPin, Phone } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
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
  /** Only on my own profile: my phone under the city, and tapping the photo changes it. */
  phone?: string | null;
  onPhotoPress?: () => void;
  photoBusy?: boolean;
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

/** The photo; on my own profile it opens the gallery, with a camera button on its corner. */
function HeroPhoto({
  name,
  photoUrl,
  onPress,
  busy,
}: {
  name: string | null;
  photoUrl: string | null;
  onPress?: () => void;
  busy?: boolean;
}) {
  const photo = <Avatar name={name} photoUrl={photoUrl} size={84} />;
  if (!onPress) return photo;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={photoUrl ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
    >
      {photo}
      <View
        style={{
          position: 'absolute',
          right: -8,
          bottom: -8,
          width: 32,
          height: 32,
          borderRadius: 16,
          borderWidth: 2.5,
          borderColor: colors.ink,
          backgroundColor: colors.yellow,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Camera size={16} color={colors.ink} strokeWidth={2.5} />}
      </View>
    </Pressable>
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
 * Top card of a profile (professional or client): photo on the left, name, city and badges beside it,
 * and the categories underneath when there are any. Compact, so the ratings show without scrolling.
 */
export function ProfileHero({ name, photoUrl, city, verified, badges, categories = [], phone, onPhotoPress, photoBusy }: ProfileHeroProps) {
  return (
    <Sticker color={colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <HeroPhoto name={name} photoUrl={photoUrl} onPress={onPhotoPress} busy={photoBusy} />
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
          {phone && <InfoLine icon={Phone} text={phone} />}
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
