import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { Sticker } from './Sticker';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message?: string;
  /** Says what happens ("Sair"), never just "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  /** "Cancelar", a tap outside the card or the Android back button. */
  onCancel: () => void;
}

/** Asks before an action the user may have tapped by mistake. Looks the same on iPhone and Android. */
export function ConfirmModal({ visible, title, message, confirmLabel, cancelLabel = 'Cancelar', onConfirm, onCancel }: ConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'center', padding: spacing.xl }}>
        <Pressable
          onPress={onCancel}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,17,20,0.55)' }]}
          accessibilityLabel="Fechar"
        />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
          <Sticker contentStyle={{ padding: spacing.xl, gap: spacing.xl }}>
            <View style={{ gap: spacing.sm }}>
              <AppText variant="h2">{title}</AppText>
              {message && <AppText color={colors.muted}>{message}</AppText>}
            </View>
            <View style={{ gap: spacing.md }}>
              <Button label={confirmLabel} variant="destructive" onPress={onConfirm} />
              <Button label={cancelLabel} variant="outline" onPress={onCancel} />
            </View>
          </Sticker>
        </View>
      </View>
    </Modal>
  );
}
