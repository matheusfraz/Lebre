import { router } from 'expo-router';
import { Alert } from 'react-native';
import { firstName } from '@/lib/format';
import { useBlock, useUnblock } from '../api';

/**
 * Block and unblock with the confirmation and the messages around them, shared by the profile menu, the
 * chat and Usuários bloqueados. The blocked person is never told.
 */
export function useBlockActions() {
  /** Someone I blocked is only in Usuários bloqueados, so their profile (and a chat under it) closes. */
  const leaveProfile = () => router.dismissTo('/home');

  const block = useBlock();
  const unblock = useUnblock();

  /** After a block (also from a report): booked services are not cancelled, so say what to do with them. */
  function announceBlocked(name: string | null, bookedServices: number) {
    const who = firstName(name) || 'Essa pessoa';
    if (bookedServices > 0) {
      const one = bookedServices === 1;
      Alert.alert(
        'Usuário bloqueado',
        `Vocês ainda têm ${one ? 'um serviço agendado' : `${bookedServices} serviços agendados`}. O bloqueio não cancela ${one ? 'o serviço' : 'os serviços'}: se não quiser mais, cancele em Pedidos e informe o motivo.`,
      );
    } else {
      Alert.alert('Usuário bloqueado', `${who} não consegue mais falar com você nem ver você no Lebre.`);
    }
  }

  function confirmBlock(person: { id: string; name: string | null }) {
    const who = firstName(person.name) || 'esta pessoa';
    Alert.alert(
      `Bloquear ${who}?`,
      'Vocês não vão mais trocar mensagens, pedidos nem orçamentos, e essa pessoa some do app para você, inclusive das conversas. Ela não fica sabendo. Para ver quem você bloqueou ou desbloquear, abra Perfil > Usuários bloqueados.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Bloquear',
          style: 'destructive',
          onPress: () =>
            block.mutate(person.id, {
              onSuccess: (result) => {
                leaveProfile();
                announceBlocked(person.name, result.bookedServices);
              },
              onError: () => Alert.alert('Não foi possível bloquear', 'Tente de novo em instantes.'),
            }),
        },
      ],
    );
  }

  function confirmUnblock(person: { id: string; name: string | null }, onDone?: () => void) {
    const who = firstName(person.name) || 'esta pessoa';
    Alert.alert(
      `Desbloquear ${who}?`,
      'Vocês voltam a poder trocar mensagens, pedidos e orçamentos. O que o bloqueio encerrou não volta.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desbloquear',
          onPress: () =>
            unblock.mutate(person.id, {
              onSuccess: () => onDone?.(),
              onError: () => Alert.alert('Não foi possível desbloquear', 'Tente de novo em instantes.'),
            }),
        },
      ],
    );
  }

  return { confirmBlock, confirmUnblock, announceBlocked, leaveProfile, busy: block.isPending || unblock.isPending };
}
