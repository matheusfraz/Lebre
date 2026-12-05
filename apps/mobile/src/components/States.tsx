import { Image } from 'expo-image';
import { ActivityIndicator, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';

export function Loading() {
  return (
    <View style={{ paddingVertical: spacing.xxl * 2, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={colors.purple} />
    </View>
  );
}

interface EmptyProps {
  title: string;
  message?: string;
  action?: string;
  onAction?: () => void;
}

/** Empty or error state, with the mascot. */
export function EmptyState({ title, message, action, onAction }: EmptyProps) {
  return (
    <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl }}>
      <Image source={require('../../assets/images/mascot.png')} style={{ width: 150, height: 112 }} contentFit="contain" />
      <AppText variant="h2" center>
        {title}
      </AppText>
      {message && (
        <AppText color={colors.muted} center>
          {message}
        </AppText>
      )}
      {action && <Button label={action} onPress={onAction} compact variant="secondary" />}
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Tente de novo em instantes.';
  return <EmptyState title="Algo deu errado" message={message} action={onRetry ? 'Tentar de novo' : undefined} onAction={onRetry} />;
}
