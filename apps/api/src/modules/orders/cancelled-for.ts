/**
 * Professionals told by a notification that the client cancelled the order: the ones with a quote still active
 * and the one a direct order was waiting for. Whoever refused it, let the deadline pass or had the quote
 * rejected was already out of it, and only finds the note in the chat.
 */
export function cancelledFor(
  order: { type: string; status: string; targetProfessionalId: string | null },
  activeQuotes: { professionalId: string }[],
): string[] {
  const waiting = order.type === 'DIRECT' && order.status === 'OPEN' && order.targetProfessionalId;
  return [...new Set([...(waiting ? [waiting] : []), ...activeQuotes.map((q) => q.professionalId)])];
}
