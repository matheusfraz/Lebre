import type { Category } from '@lebre/shared';
import { BadgeCheck, MapPin, Phone, Star, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, FittedText, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { border, categoryStyle, colors, radius, spacing } from '@/theme';
import type { ProfileRating } from './ProfileNumbers';
import { ProfilePhoto } from './ProfilePhoto';

const PHOTO = 118;
/** Part of the photo above the card, over the colored top of the page. */
const RISE = 52;
/** Part of the rating that comes out under the photo. */
const RATING_DROP = 14;

interface ProfileCardProps {
  name: string | null;
  photoUrl: string | null;
  /** On the photo: for their work, or as a client for who is only a client. Undefined while it loads. */
  rating: ProfileRating | undefined;
  verified?: boolean;
  /** "Atende em …" for a professional, or the city of the address. Never the street. */
  city: string | null;
  /** Only on my own profile: nobody else sees my number. */
  phone?: string | null;
  badges: ReactNode;
  categories?: Pick<Category, 'id' | 'name' | 'slug'>[];
  /** Only on my own profile, to change the photo. */
  onPhotoPress?: () => void;
  photoBusy?: boolean;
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

/** The categories side by side (a professional has 1 to 3), each in its color. Alone, the icon goes beside the name, in a lower strip. The black lines are the background showing between them. */
function CategoryStrip({ categories }: { categories: Pick<Category, 'id' | 'name' | 'slug'>[] }) {
  const alone = categories.length === 1;
  return (
    <View style={{ flexDirection: 'row', gap: border.width, paddingTop: border.width, backgroundColor: border.color }}>
      {categories.map((c) => {
        const { icon: Icon, color } = categoryStyle(c.slug);
        return (
          <View
            key={c.slug}
            style={{
              flex: 1,
              flexDirection: alone ? 'row' : 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: alone ? spacing.sm : 4,
              paddingVertical: alone ? 9 : 10,
              paddingHorizontal: 6,
              backgroundColor: color,
            }}
          >
            <Icon size={20} color={colors.ink} strokeWidth={2.5} />
            {/* Capped: with three to a line, a bigger letter would split a long name in the middle of the word. */}
            {alone ? (
              <FittedText variant="label">{c.name}</FittedText>
            ) : (
              <AppText variant="small" center maxFontSizeMultiplier={1.15} style={{ fontWeight: '700' }}>
                {c.name}
              </AppText>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** The rating as a yellow label over the bottom of the photo: "★ 4,9 (128)", or "Novo". */
function RatingLabel({ rating }: { rating: ProfileRating }) {
  const { average, count } = rating;
  return (
    <View
      accessible
      accessibilityLabel={
        average == null ? 'Novo no Lebre' : `Nota ${formatRating(average)}, de ${count} ${count === 1 ? 'avaliação' : 'avaliações'}`
      }
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: spacing.md,
        paddingVertical: 3,
        borderRadius: radius.pill,
        borderWidth: border.width,
        borderColor: border.color,
        backgroundColor: colors.yellow,
      }}
    >
      <Star size={16} color={colors.ink} fill={colors.ink} />
      <FittedText variant="h3" maxFontSizeMultiplier={1.15}>
        {average == null ? 'Novo' : formatRating(average)}
      </FittedText>
      {average != null && <FittedText variant="small" maxFontSizeMultiplier={1.15}>{`(${count})`}</FittedText>}
    </View>
  );
}

const line = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.md, rowGap: 6 } as const;

/** First card of every profile, mine or not: the photo with the rating coming out of the top, name, city and categories, centered. */
export function ProfileCard({
  name,
  photoUrl,
  rating,
  verified,
  city,
  phone,
  badges,
  categories = [],
  onPhotoPress,
  photoBusy,
}: ProfileCardProps) {
  return (
    <View style={{ paddingTop: RISE }}>
      <Sticker
        bottom={categories.length > 0 && <CategoryStrip categories={categories} />}
        contentStyle={{
          paddingTop: PHOTO - RISE + RATING_DROP + spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.lg,
          gap: spacing.sm,
        }}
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
      </Sticker>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' }} pointerEvents="box-none">
        <ProfilePhoto name={name} photoUrl={photoUrl} size={PHOTO} onPress={onPhotoPress} busy={photoBusy} />
      </View>
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: PHOTO + RATING_DROP,
          alignItems: 'center',
          justifyContent: 'flex-end',
        }}
        pointerEvents="none"
      >
        {rating && <RatingLabel rating={rating} />}
      </View>
    </View>
  );
}
