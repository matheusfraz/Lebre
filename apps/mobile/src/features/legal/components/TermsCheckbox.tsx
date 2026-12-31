import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components';
import { colors, font, radius, spacing } from '@/theme';

const link = { color: colors.purple, fontWeight: font.bold, textDecorationLine: 'underline' } as const;

/**
 * "Li e aceito os Termos de Uso e a Política de Privacidade". Tapping the box or the sentence checks it;
 * the two names open the texts instead.
 */
export function TermsCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel="Li e aceito os Termos de Uso e a Política de Privacidade"
      onPress={() => onChange(!checked)}
      hitSlop={6}
      style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: radius.sm - 3,
          borderWidth: 2,
          borderColor: colors.control,
          backgroundColor: checked ? colors.yellow : colors.white,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked && <Check size={18} color={colors.ink} strokeWidth={3} />}
      </View>
      <AppText style={{ flex: 1 }}>
        Li e aceito os{' '}
        <AppText accessibilityRole="link" style={link} onPress={() => router.push('/legal/terms')}>
          Termos de Uso
        </AppText>{' '}
        e a{' '}
        <AppText accessibilityRole="link" style={link} onPress={() => router.push('/legal/privacy')}>
          Política de Privacidade
        </AppText>
        .
      </AppText>
    </Pressable>
  );
}
