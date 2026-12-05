import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { SendHorizontal } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, GridBackground, Header, Loading } from '@/components';
import { useSession } from '@/features/auth/session';
import { colors, radius, spacing } from '@/theme';
import { useMessages, useSendMessage } from '../api';

export function ChatScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { me } = useSession();
  const messages = useMessages(id);
  const send = useSendMessage(id);
  const [text, setText] = useState('');
  const list = useRef<FlatList>(null);

  useEffect(() => {
    if (messages.data?.length) setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
  }, [messages.data?.length]);

  function submit() {
    const value = text.trim();
    if (!value) return;
    setText('');
    send.mutate(value);
  }

  return (
    <View style={{ flex: 1 }}>
      <GridBackground />
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm }}>
            <Header title={name || 'Conversa'} />
          </View>
          {messages.isLoading ? (
            <Loading />
          ) : (
            <FlatList
              ref={list}
              data={messages.data}
              keyExtractor={(m) => m.id}
              contentContainerStyle={{ padding: spacing.xl, gap: spacing.sm }}
              renderItem={({ item }) => {
                const mine = item.authorId === me?.id;
                return (
                  <View
                    style={{
                      alignSelf: mine ? 'flex-end' : 'flex-start',
                      maxWidth: '80%',
                      backgroundColor: mine ? colors.purple : colors.white,
                      borderWidth: 2,
                      borderColor: colors.ink,
                      borderRadius: radius.lg,
                      borderBottomRightRadius: mine ? 6 : radius.lg,
                      borderBottomLeftRadius: mine ? radius.lg : 6,
                      padding: spacing.md,
                      gap: 4,
                    }}
                  >
                    {item.photoUrl && <Image source={{ uri: item.photoUrl }} style={{ width: 200, height: 200, borderRadius: radius.md }} />}
                    {item.text && <AppText color={mine ? colors.white : colors.text}>{item.text}</AppText>}
                    <AppText variant="caption" color={mine ? colors.purpleSoft : colors.subtle} style={{ alignSelf: 'flex-end', fontWeight: '500' }}>
                      {new Date(item.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </AppText>
                  </View>
                );
              }}
            />
          )}
          <View style={{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, alignItems: 'flex-end' }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Escreva uma mensagem"
              placeholderTextColor={colors.subtle}
              multiline
              style={{ flex: 1, minHeight: 50, maxHeight: 120, borderWidth: 2.5, borderColor: colors.ink, borderRadius: radius.lg, backgroundColor: colors.white, paddingHorizontal: spacing.lg, paddingTop: 13, fontSize: 16, color: colors.text }}
            />
            <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel="Enviar" disabled={!text.trim()}>
              <View style={{ width: 50, height: 50, borderRadius: radius.md, borderWidth: 2.5, borderColor: colors.ink, backgroundColor: text.trim() ? colors.yellow : colors.white, alignItems: 'center', justifyContent: 'center' }}>
                <SendHorizontal size={22} color={colors.ink} strokeWidth={2.5} />
              </View>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
