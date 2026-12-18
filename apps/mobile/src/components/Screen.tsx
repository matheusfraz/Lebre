import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { GridBackground } from './GridBackground';

interface ScreenProps {
  children: ReactNode;
  /** Pinned to the bottom (main action). */
  footer?: ReactNode;
  scroll?: boolean;
  grid?: boolean;
  background?: string;
  edges?: Edge[];
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  footer,
  scroll = true,
  grid = true,
  background = colors.lavender,
  edges = ['top'],
  refreshing,
  onRefresh,
  contentStyle,
}: ScreenProps) {
  const content = [{ padding: spacing.xl, paddingBottom: footer ? spacing.lg : spacing.xxl * 3, gap: spacing.lg }, contentStyle];
  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      {grid && <GridBackground />}
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {scroll ? (
            <ScrollView
              contentContainerStyle={content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              refreshControl={
                onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.purple} /> : undefined
              }
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[{ flex: 1 }, content]}>{children}</View>
          )}
          {footer && (
            <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.md, paddingTop: spacing.sm }}>
              {footer}
            </SafeAreaView>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
