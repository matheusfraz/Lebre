import type { Category } from '@lebre/shared';
import { BadgeCheck, MapPin, Phone, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, FittedText, Sticker } from '@/components';
import { categoryStyle, colors, radius, spacing } from '@/theme';
import { ProfilePhoto } from './ProfilePhoto';

const PHOTO = 92;
/** Part of the photo above the card, over the colored top of the page. */
const RISE = 40;

interface MyProfileCardProps {
  name: string | null;
  photoUrl: string | null;
  verified: boolean;
  /** "Atende em …" for a professional, or the city of the address. Never the street. */
  city: string | null;
  phone: string | null;
  badges: ReactNode;
  categories: Pick<Category, 'id' | 'name' | 'slug'>[];
  onPhotoPress: () => void;
  photoBusy: boolean;
}

function InfoLine({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon size={15} color={colors.muted} strokeWidth={2.5} />
      <FittedText variant="small" color={colors.muted}>
        {text}
      </FittedText>
    </View>
  );
}

function CategoryPill({ category }: { category: Pick<Category, 'name' | 'slug'> }) {
  const { icon: Icon, color } = categoryStyle(category.slug);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
        backgroundColor: color,
      }}
    >
      <Icon size={15} color={colors.ink} strokeWidth={2.5} />
      <FittedText variant="small" style={{ fontWeight: '700' }}>
        {category.name}
      </FittedText>
    </View>
  );
}

const line = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.md, rowGap: 6 } as const;

/** First card of my own profile: my photo coming out of the top, name, city, phone and categories, centered. */
export function MyProfileCard({ name, photoUrl, verified, city, phone, badges, categories, onPhotoPress, photoBusy }: MyProfileCardProps) {
  return (
    <View style={{ paddingTop: RISE }}>
      <Sticker
        contentStyle={{ paddingTop: PHOTO - RISE + spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm }}
      >
        <View style={{ ...line, flexWrap: 'nowrap', alignItems: 'center', columnGap: 6 }}>
          <AppText variant="h1" numberOfLines={2} style={{ flexShrink: 1, fontSize: 26, lineHeight: 32, textAlign: 'center' }}>
            {name ?? 'Usuário do Lebre'}
          </AppText>
          {verified && (
            <BadgeCheck size={23} color={colors.ink} fill={colors.yellow} strokeWidth={2} accessibilityLabel="Documentos verificados" />
          )}
        </View>
        {(city || phone) && (
          <View style={line}>
            {city && <InfoLine icon={MapPin} text={city} />}
            {phone && <InfoLine icon={Phone} text={phone} />}
          </View>
        )}
        <View style={line}>{badges}</View>
        {categories.length > 0 && (
          <View style={{ ...line, columnGap: 6, marginTop: 4 }}>
            {categories.map((c) => (
              <CategoryPill key={c.slug} category={c} />
            ))}
          </View>
        )}
      </Sticker>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' }} pointerEvents="box-none">
        <ProfilePhoto name={name} photoUrl={photoUrl} size={PHOTO} round onPress={onPhotoPress} busy={photoBusy} />
      </View>
    </View>
  );
}
