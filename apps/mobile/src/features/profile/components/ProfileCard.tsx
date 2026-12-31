import type { Category } from '@lebre/shared';
import { Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, FittedText, Sticker } from '@/components';
import { formatRating } from '@/lib/format';
import { border, categoryStyle, colors, spacing } from '@/theme';
import type { ProfileRating } from './ProfileNumbers';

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

function NumberColumn({ value, label, star, first }: { value: string; label: string; star?: boolean; first?: boolean }) {
  return (
    <View
      accessible
      style={{
        flex: 1,
        alignItems: 'center',
        paddingHorizontal: 4,
        borderLeftWidth: first ? 0 : 1,
        borderColor: colors.gridLine,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {star && <Star size={19} color={colors.star} fill={colors.star} />}
        <FittedText variant="h2" maxFontSizeMultiplier={1.3} style={{ fontSize: 24, lineHeight: 30 }}>
          {value}
        </FittedText>
      </View>
      <AppText variant="small" color={colors.muted} center maxFontSizeMultiplier={1.3} style={{ fontSize: 13 }}>
        {label}
      </AppText>
    </View>
  );
}

interface ProfileCardProps {
  /** Works on Lebre: the services are the ones they did, not hired. */
  professional: boolean;
  /** For their work, or as a client for who is only a client. Undefined while it loads. */
  rating: ProfileRating | undefined;
  /** Services finished. Null while it loads. */
  done: number | null;
  categories?: Pick<Category, 'id' | 'name' | 'slug'>[];
}

/** First card of every profile, over the edge of the colored top, with the black outline of the brand: the rating, the services, what was kept of them, and the categories closing it. */
export function ProfileCard({ professional, rating, done, categories = [] }: ProfileCardProps) {
  const one = done === 1;
  const doneLabel = professional ? (one ? 'serviço feito' : 'serviços feitos') : one ? 'contratado' : 'contratados';
  return (
    <Sticker
      outlined
      bottom={categories.length > 0 && <CategoryStrip categories={categories} />}
      contentStyle={{ flexDirection: 'row', paddingVertical: 14, paddingHorizontal: spacing.xs }}
    >
      {!rating ? (
        <NumberColumn first value="–" label="avaliações" />
      ) : rating.average == null ? (
        <NumberColumn first value="Novo" label="no Lebre" />
      ) : (
        <NumberColumn
          first
          star
          value={formatRating(rating.average)}
          label={`${rating.count} ${rating.count === 1 ? 'avaliação' : 'avaliações'}`}
        />
      )}
      <NumberColumn value={done == null ? '–' : String(done)} label={doneLabel} />
      {rating?.kept != null && <NumberColumn value={`${rating.kept}%`} label="cumpridos" />}
    </Sticker>
  );
}
