import type { BookingDetail } from '@lebre/shared';
import { router } from 'expo-router';
import { CheckCircle2, Clock, Flag, ThumbsUp, TriangleAlert } from 'lucide-react-native';
import { type ReactNode, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText, Button, SectionHeader, Sticker } from '@/components';
import { formatSchedule } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useBookingAction, useReportIncident } from '../api';

interface ServiceProgressProps {
  booking: BookingDetail;
  isPro: boolean;
  /** First name of the other side, empty when there is none. */
  other: string;
  /** Read the service again: it may have changed meanwhile. */
  onStale: () => void;
}

/**
 * What each side can do to end a booked service. Both have the same "Concluir serviço", from the booked time on. The
 * client's ends it at once; the professional's asks the client, who has 3 days to disagree. Also "Não veio", and the
 * professional's answer to it. It goes inside the card of the service, so nothing here has a shadow.
 */
export function ServiceProgress({ booking: b, isPro, other, onStale }: ServiceProgressProps) {
  const action = useBookingAction(b.id);
  const incident = useReportIncident(b.id);
  const [missing, setMissing] = useState(false);
  const busy = action.isPending || incident.isPending;
  const started = useStarted(b.scheduledStart);
  const onError = (e: Error) => {
    Alert.alert('Não deu certo', e.message);
    onStale();
  };

  if (b.status === 'NO_SHOW')
    return isPro ? (
      <NoShowAnswer booking={b} other={other} busy={busy} onContest={() => action.mutate('contest', { onError })} />
    ) : (
      <Note icon={Clock} title="Seu pedido está aberto de novo">
        Outros profissionais já podem mandar orçamentos. Acompanhe em Pedidos.
      </Note>
    );
  if (b.status !== 'SCHEDULED') return null;

  const waiting = !!b.completedByProAt;

  if (isPro) {
    if (waiting)
      return (
        <Note icon={Clock} title={`Esperando ${other || 'o cliente'}`}>
          Sua vaga já está livre. Se ninguém responder até {formatSchedule(b.answerUntil!)}, o serviço se encerra sozinho.
        </Note>
      );
    return (
      <>
        {b.notDoneAt && (
          <Note icon={TriangleAlert} title={`${other || 'O cliente'} disse que ainda não terminou`}>
            Combine pelo chat o que falta e conclua de novo quando terminar. Sua vaga continua livre.
          </Note>
        )}
        {started ? (
          <Button
            flat
            label="Concluir serviço"
            icon={CheckCircle2}
            loading={action.isPending}
            onPress={() => action.mutate('done', { onError })}
          />
        ) : (
          <FromThen start={b.scheduledStart} />
        )}
      </>
    );
  }

  const finish = () => action.mutate('confirm', { onError, onSuccess: () => router.push(`/reviews/${b.id}`) });
  const name = other || 'O profissional';

  if (missing)
    return (
      <Sticker shadow={false} color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <AppText variant="h3">{name} não veio?</AppText>
        <AppText variant="small">
          O serviço se encerra e seu pedido volta a receber orçamentos de outros profissionais. {name} recebe um aviso e pode contestar.
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button flat label="Voltar" variant="outline" compact style={{ flex: 1 }} onPress={() => setMissing(false)} />
          <Button
            flat
            label="Não veio"
            icon={TriangleAlert}
            compact
            style={{ flex: 1 }}
            loading={incident.isPending}
            onPress={() => incident.mutate('NO_SHOW', { onError })}
          />
        </View>
      </Sticker>
    );

  if (waiting)
    return (
      <>
        <Note icon={CheckCircle2} title={`${name} marcou como concluído`}>
          O serviço terminou mesmo? Se você não responder até {formatSchedule(b.answerUntil!)}, ele se encerra sozinho.
        </Note>
        <Button
          flat
          label="Concluir e avaliar"
          icon={CheckCircle2}
          disabled={busy}
          loading={action.variables === 'confirm' && busy}
          onPress={finish}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {b.notDoneAt ? (
            <Button
              flat
              label="Relatar problema"
              icon={Flag}
              compact
              variant="outline"
              style={{ flexGrow: 1 }}
              onPress={() =>
                router.push({ pathname: '/report/[id]', params: { id: b.professionalId, name: b.professional.user.name ?? '' } })
              }
            />
          ) : (
            <Button
              flat
              label="Ainda não terminou"
              compact
              variant="outline"
              style={{ flexGrow: 1 }}
              disabled={busy}
              onPress={() => action.mutate('not-done', { onError })}
            />
          )}
          {started && (
            <Button
              flat
              label="Não veio"
              compact
              variant="outline"
              style={{ flexGrow: 1 }}
              disabled={busy}
              onPress={() => setMissing(true)}
            />
          )}
        </View>
      </>
    );

  return (
    <>
      {b.notDoneAt && (
        <Note icon={Clock} title={`Avisamos ${other || 'o profissional'}`}>
          Combine pelo chat o que falta. Quando terminar, qualquer um dos dois pode concluir.
        </Note>
      )}
      {started ? (
        <Button flat label="Concluir serviço" icon={CheckCircle2} loading={action.isPending} disabled={busy} onPress={finish} />
      ) : (
        <FromThen start={b.scheduledStart} />
      )}
      {started && !b.notDoneAt && (
        <>
          <SectionHeader title="O profissional não chegou?" />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              flat
              label="Está atrasado"
              compact
              variant="outline"
              style={{ flex: 1 }}
              disabled={busy || incident.isSuccess}
              onPress={() => incident.mutate('LATE', { onError })}
            />
            <Button
              flat
              label="Não veio"
              icon={TriangleAlert}
              compact
              variant="outline"
              style={{ flex: 1 }}
              disabled={busy}
              onPress={() => setMissing(true)}
            />
          </View>
          {incident.isSuccess && (
            <AppText variant="small" color={colors.muted}>
              Registramos. Obrigado por avisar.
            </AppText>
          )}
        </>
      )}
    </>
  );
}

/** Whether the booked time has come, noticed also on a screen left open. */
function useStarted(start: string): boolean {
  const left = new Date(start).getTime() - Date.now();
  const [, refresh] = useState(0);
  useEffect(() => {
    // A phone cannot hold a timer for many days; nobody leaves the screen open that long.
    if (left <= 0 || left > 86_400_000) return;
    const timer = setTimeout(() => refresh((n) => n + 1), left + 500);
    return () => clearTimeout(timer);
  });
  return left <= 0;
}

function FromThen({ start }: { start: string }) {
  return (
    <AppText variant="small" color={colors.muted}>
      Em {formatSchedule(start)} aparece aqui o botão para concluir o serviço.
    </AppText>
  );
}

/** The professional's side of a no-show: "Eu fui" while there is time, then how it ended. */
function NoShowAnswer({
  booking: b,
  other,
  busy,
  onContest,
}: {
  booking: BookingDetail;
  other: string;
  busy: boolean;
  onContest: () => void;
}) {
  if (!b.noShow) return null;
  const { status, contestUntil } = b.noShow;
  if (status === 'OPEN')
    return (
      <>
        <Note icon={TriangleAlert} title={`${other || 'O cliente'} avisou que você não veio`}>
          Se você foi, avise até {formatSchedule(contestUntil)}. Sem resposta, conta como falta. Faltas com dois clientes em 30 dias deixam
          você 7 dias sem pedidos abertos.
        </Note>
        <Button flat label="Eu fui" icon={ThumbsUp} loading={busy} onPress={onContest} />
      </>
    );
  const ended = {
    CONTESTED: ['Contestação enviada', 'A equipe do Lebre vai analisar o caso e a conversa de vocês. Enquanto isso, a falta não conta.'],
    CONFIRMED: ['Conta como falta', 'Faltas com dois clientes em 30 dias deixam você 7 dias sem pedidos abertos.'],
    DISMISSED: ['Falta retirada', 'Analisamos sua contestação, e esta falta não conta.'],
  }[status];
  return (
    <Note icon={status === 'CONTESTED' ? Clock : status === 'DISMISSED' ? ThumbsUp : TriangleAlert} title={ended[0]}>
      {ended[1]}
    </Note>
  );
}

function Note({ icon: Icon, title, children }: { icon: typeof Clock; title: string; children: ReactNode }) {
  return (
    <Sticker shadow={false} color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon size={20} color={colors.ink} strokeWidth={2.5} />
        <AppText variant="h3" style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      <AppText variant="small">{children}</AppText>
    </Sticker>
  );
}
