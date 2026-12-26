import { Image } from 'expo-image';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, CategoryCircle, SectionHeader, Sticker } from '@/components';
import { border, colors, radius, spacing } from '@/theme';
import { OrderModal } from './OrderModal';

interface OrderBriefProps {
  title: string;
  orderId: string;
  description: string;
  categorySlug: string;
  /** Left out where the screen already says it. */
  address?: { text?: string; neighborhood: string };
  photoUrl?: string;
  /** Until when the client wants it, while someone still has to be chosen. */
  wanted?: string;
}

/** What was asked, in one line. Tap to see all of it: the whole text, the photos and the address. */
export function OrderBrief({ title, orderId, description, categorySlug, address, photoUrl, wanted }: OrderBriefProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SectionHeader title={title} />
      <Sticker shadow={false}>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${title}: ${description}. Ver tudo`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.md,
            backgroundColor: pressed ? colors.lavender : colors.white,
          })}
        >
          {photoUrl ? (
            <Image
              source={{ uri: photoUrl }}
              contentFit="cover"
              style={{
                width: 50,
                height: 50,
                borderRadius: radius.md - 2,
                borderWidth: border.width,
                borderColor: border.color,
                backgroundColor: colors.lavender,
              }}
            />
          ) : (
            <CategoryCircle slug={categorySlug} />
          )}
          <View style={{ flex: 1, gap: 1 }}>
            <AppText numberOfLines={1} style={{ fontWeight: '700' }}>
              {description}
            </AppText>
            {wanted && (
              <AppText variant="small" numberOfLines={1}>
                {wanted}
              </AppText>
            )}
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {address ? (address.text ?? address.neighborhood) : 'Ver detalhes do pedido'}
            </AppText>
          </View>
          <ChevronRight size={22} color={colors.ink} strokeWidth={2.5} />
        </Pressable>
      </Sticker>
      <OrderModal orderId={open ? orderId : null} onClose={() => setOpen(false)} here />
    </>
  );
}
