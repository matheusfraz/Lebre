import { View } from 'react-native';
import { AppText, Avatar, Button, EmptyState, ErrorState, Header, Loading, Screen, Sticker } from '@/components';
import { personName } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useBlockedUsers } from '../api';
import { useBlockActions } from '../hooks/useBlockActions';

/** Perfil > Conta > Usuários bloqueados: everyone I blocked, each with "Desbloquear". */
export function BlockedUsersScreen() {
  const blocked = useBlockedUsers();
  const { confirmUnblock, busy } = useBlockActions();

  return (
    <Screen onRefresh={() => blocked.refetch()} refreshing={blocked.isRefetching}>
      <Header title="Usuários bloqueados" />
      {blocked.isLoading ? (
        <Loading />
      ) : blocked.error ? (
        <ErrorState error={blocked.error} onRetry={() => blocked.refetch()} />
      ) : !blocked.data?.length ? (
        <EmptyState title="Ninguém bloqueado" message="Para bloquear alguém, toque em ⋯ no perfil da pessoa." />
      ) : (
        <>
          <AppText color={colors.muted}>
            Vocês não trocam mensagens, pedidos nem orçamentos, e um não aparece para o outro na busca e nos favoritos.
          </AppText>
          {blocked.data.map((u) => (
            <Sticker key={u.id} contentStyle={{ padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Avatar name={u.name} photoUrl={u.photoUrl} size={48} />
              <View style={{ flex: 1 }}>
                <AppText variant="h3" numberOfLines={1}>
                  {personName(u, 'Usuário do Lebre')}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  Bloqueado em {new Date(u.blockedAt).toLocaleDateString('pt-BR')}
                </AppText>
              </View>
              <Button label="Desbloquear" variant="secondary" compact disabled={busy} onPress={() => confirmUnblock(u)} />
            </Sticker>
          ))}
        </>
      )}
    </Screen>
  );
}
