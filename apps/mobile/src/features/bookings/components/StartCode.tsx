import type { BookingDetail } from '@lebre/shared';
import { useState } from 'react';
import { AppText, CodeBoxes, CodeInput } from '@/components';
import { formatDay } from '@/lib/format';
import { colors } from '@/theme';
import { useStartBooking } from '../api';

const LENGTH = 4;
const HEIGHT = 62;

interface ShowCodeProps {
  code: string;
  other: string;
  /** Smaller and lighter, for a card that shows more than the code. */
  brief?: boolean;
}

/** The client's side of a booked service: the code they give the professional, and only on arrival. */
export function ShowCode({ code, other, brief }: ShowCodeProps) {
  return (
    <>
      <AppText variant="h3">Seu código</AppText>
      <CodeBoxes code={code} length={LENGTH} height={brief ? 56 : HEIGHT} color={brief ? colors.lavender : undefined} />
      <AppText variant="small" color={colors.muted}>
        Passe só quando {other || 'o profissional'} chegar.{!brief && ' Sem o código, o serviço não começa.'}
      </AppText>
    </>
  );
}

interface TypeCodeProps {
  booking: BookingDetail;
  other: string;
  /** Read the service again: it may have changed meanwhile. */
  onStale: () => void;
}

/** The professional's side: they ask for the code on arrival and type it. It works only on the booked day. */
export function TypeCode({ booking: b, other, onStale }: TypeCodeProps) {
  const start = useStartBooking(b.id);
  const [typed, setTyped] = useState('');
  const client = other || 'o cliente';

  if (new Date(b.scheduledStart).toDateString() !== new Date().toDateString())
    return (
      <>
        <AppText variant="h3">Peça o código ao chegar</AppText>
        <AppText variant="small" color={colors.muted}>
          {other || 'O cliente'} passa 4 números quando você chegar. No dia {formatDay(b.scheduledStart)} aparece aqui o lugar para digitar.
          Sem o código, o serviço não começa.
        </AppText>
      </>
    );

  return (
    <>
      <AppText variant="h3">Chegou? Digite o código de {client}</AppText>
      <CodeInput
        source="person"
        length={LENGTH}
        height={HEIGHT}
        value={typed}
        disabled={start.isPending}
        onChange={(code) => {
          setTyped(code);
          if (start.error) start.reset();
        }}
        onComplete={(code) =>
          start.mutate(code, {
            onError: () => {
              setTyped('');
              onStale();
            },
          })
        }
      />
      {start.error ? (
        <AppText variant="small" color={colors.danger} style={{ fontWeight: '700' }}>
          {start.error.message}
        </AppText>
      ) : (
        <AppText variant="small" color={colors.muted}>
          {start.isPending ? 'Conferindo o código…' : 'Sem o código até 23h59, conta como serviço não cumprido.'}
        </AppText>
      )}
    </>
  );
}
