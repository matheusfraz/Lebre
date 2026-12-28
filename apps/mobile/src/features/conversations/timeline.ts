import { formatBRL, type BookingSummary, type Message, type MessageEvent } from '@lebre/shared';
import { finishedAt, firstName, formatPastDay, sameDay } from '@/lib/format';

/** What a line of the history tells: a note of the API, or the order, the accepted quote and the end of a service. */
export type HistoryKind = MessageEvent | 'ORDER' | 'QUOTE_ACCEPTED' | 'SERVICE_DONE' | 'SERVICE_MISSED';

export type TimelineItem =
  | { type: 'day'; id: string; label: string }
  | { type: 'message'; id: string; at: string; message: Message }
  | { type: 'history'; id: string; at: string; kind: HistoryKind; text: string; orderId: string | null; bookingId: string | null };

/** "R$ 200" instead of "R$ 200,00", and no full stop: a line, not a sentence. */
const short = (text: string) => text.replace(/(R\$\s?[\d.]+),00(?!\d)/g, '$1').replace(/\.$/, '');

function fromMessage(m: Message, myId?: string, otherName?: string | null): TimelineItem {
  const line = { type: 'history', id: m.id, at: m.createdAt, orderId: m.orderId, bookingId: m.bookingId } as const;
  if (m.event) return { ...line, kind: m.event, text: short(m.text ?? '') };
  if (m.bookingId) return { ...line, kind: 'QUOTE_ACCEPTED', text: short(m.text ?? 'Orçamento aceito') };
  if (m.orderId) {
    const who = m.authorId === myId ? 'Você' : firstName(otherName) || 'O cliente';
    const what = (m.text ?? 'Pedido').replace(/^Pedido/, 'pedido');
    return { ...line, kind: 'ORDER', text: `${who} fez um ${what}` };
  }
  return { type: 'message', id: m.id, at: m.createdAt, message: m };
}

/** The end of a service, which is not a message of the chat: when it was completed, or the end of the day nobody typed the code. */
function endOf(b: BookingSummary): TimelineItem | undefined {
  const line = { type: 'history', id: `end-${b.id}`, orderId: b.orderId, bookingId: b.id } as const;
  const amount = short(formatBRL(b.quote.amountCents));
  const done = finishedAt(b);
  if (b.status === 'COMPLETED' && done) return { ...line, at: done, kind: 'SERVICE_DONE', text: `Serviço de ${amount} concluído` };
  if (b.status !== 'NO_SHOW') return undefined;
  const night = new Date(b.scheduledStart);
  night.setHours(23, 59, 59, 0);
  return { ...line, at: night.toISOString(), kind: 'SERVICE_MISSED', text: `Serviço de ${amount} não realizado` };
}

interface TimelineInput {
  /** Newest first. */
  messages: Message[];
  services: BookingSummary[];
  /** There are older messages to load: what is older than the ones here waits for them. */
  hasOlder: boolean;
  myId?: string;
  otherName?: string | null;
}

/** The chat, newest first: what they wrote, each step of their orders in a line, and the day over the first item of each one. */
export function timelineOf({ messages, services, hasOlder, myId, otherName }: TimelineInput): TimelineItem[] {
  const oldest = messages.at(-1)?.createdAt;
  const ends = services.map(endOf).filter((e) => e?.type === 'history' && (!hasOlder || (!!oldest && e.at >= oldest)));
  const items = [...messages.map((m) => fromMessage(m, myId, otherName)), ...(ends as TimelineItem[])]
    .filter((i) => i.type !== 'day')
    .sort((a, b) => b.at.localeCompare(a.at));
  return items.flatMap((item, i): TimelineItem[] => {
    const older = items[i + 1];
    if (older ? sameDay(new Date(older.at), new Date(item.at)) : hasOlder) return [item];
    return [item, { type: 'day', id: `day-${item.id}`, label: formatPastDay(item.at) }];
  });
}
