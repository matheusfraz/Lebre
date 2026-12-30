import { type BookingDetail, formatBRL } from '@lebre/shared';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppText, Avatar, Sticker } from '@/components';
import { formatDay, isDeleted, personName } from '@/lib/format';
import { colors, spacing } from '@/theme';

interface FinishedServiceProps {
  booking: BookingDetail;
  /** Off, everything shows as it is. */
  fold: boolean;
  /** The receipt and the order. */
  children: ReactNode;
}

/** A service that ended, in one line: with whom, when and the price. Tap to see the receipt, the contact and the order. */
export function FinishedService({ booking: b, fold, children }: FinishedServiceProps) {
  const [open, setOpen] = useState(false);
  const wide = useWindowDimensions().width >= 350;
  if (!fold) return children;
  const { user } = b.professional;
  const name = personName(user, 'Profissional');
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <>
      <Sticker shadow={false}>
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? 'Esconder os detalhes do serviço' : `Ver tudo do serviço com ${name}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.md,
            backgroundColor: pressed ? colors.lavender : colors.white,
          })}
        >
          <Avatar name={user.name} photoUrl={user.photoUrl} size={44} round deleted={isDeleted(user)} />
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="h3" numberOfLines={1}>
              {name}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {`${formatDay(b.scheduledStart)}, ${formatBRL(b.quote.amountCents)}`}
            </AppText>
          </View>
          {/* On the narrowest phones the arrow is enough: the words would cut the name. */}
          {wide && (
            <AppText variant="small" color={colors.purpleDark} style={{ fontWeight: '700' }}>
              {open ? 'Esconder' : 'Ver detalhes'}
            </AppText>
          )}
          <Chevron size={20} color={colors.purpleDark} strokeWidth={2.5} />
        </Pressable>
      </Sticker>
      {open && children}
    </>
  );
}
