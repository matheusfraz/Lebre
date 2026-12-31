import { SUPPORT_EMAIL } from '@lebre/shared';
import * as Clipboard from 'expo-clipboard';
import { Alert, Linking } from 'react-native';

/** Opens the phone's e-mail app on a new message to the support. Without one, shows the address to copy. */
export async function writeToSupport(): Promise<void> {
  try {
    await Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Ajuda com o Lebre')}`);
  } catch {
    Alert.alert('Fale com o suporte', `Escreva para ${SUPPORT_EMAIL}`, [
      { text: 'Copiar e-mail', onPress: () => void Clipboard.setStringAsync(SUPPORT_EMAIL) },
      { text: 'Fechar', style: 'cancel' },
    ]);
  }
}
