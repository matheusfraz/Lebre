import type { ClientCard, ClientRating as Rating } from '@lebre/shared';
import { Sparkles, Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Avatar } from '@/components';
import { DELETED_ACCOUNT, isDeleted } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** Who asked: photo, first name and their stars as a client ("Novo no Lebre" until 3 professionals rated them). */
export function ClientHeader({ client, rating }: { client: ClientCard; rating: Rating | null | undefined }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Avatar name={client.firstName} photoUrl={client.photoUrl} size={46} round deleted={isDeleted(client)} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="h3" numberOfLines={1} color={isDeleted(client) ? colors.muted : undefined}>
          {isDeleted(client) ? DELETED_ACCOUNT : (client.firstName ?? 'Cliente')}
        </AppText>
        {isDeleted(client) ? null : rating?.average != null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Star size={15} color={colors.ink} fill={colors.yellow} strokeWidth={2} />
            <AppText variant="small" style={{ fontWeight: '800' }}>
              {rating.average.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              ({rating.count} {rating.count === 1 ? 'avaliação' : 'avaliações'})
            </AppText>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Sparkles size={14} color={colors.purple} strokeWidth={2.5} />
            <AppText variant="small" color={colors.purple} style={{ fontWeight: '700' }}>
              Novo no Lebre
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}
