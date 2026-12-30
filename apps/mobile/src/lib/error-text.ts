const GENERIC = 'Não foi possível concluir. Tente de novo.';
const GONE = 'Isso não está mais disponível.';

/**
 * The API writes in Portuguese what a person can act on. These are the others, in English, that can still reach a
 * screen: each one says here what to do.
 */
const TRANSLATED: Record<string, string> = {
  'CEP lookup is unavailable': 'Não foi possível buscar o CEP agora. Tente de novo em instantes.',
  'CEP not found': 'CEP não encontrado. Confira os números.',
  'Invalid CEP': 'CEP não encontrado. Confira os números.',
  'Unknown city for this CEP': 'Não reconhecemos a cidade desse CEP. Tente outro CEP ou fale com o suporte.',
  'Unknown city': 'Não reconhecemos essa cidade. Escolha outra da lista.',
  'This CEP covers the whole city: send the street and the neighborhood': 'Esse CEP vale para a cidade toda. Digite a rua e o bairro.',
  'This address is used by an order': 'Esse endereço está em um pedido seu, por isso ele fica guardado.',
  'Keep at least one address': 'Você precisa ter pelo menos um endereço.',
  'Address not found': 'Esse endereço não existe mais.',
  'Order not found': 'Esse pedido não existe mais.',
  'Quote not found': 'Esse orçamento não existe mais.',
  'Booking not found': 'Esse serviço não existe mais.',
  'Conversation not found': 'Essa conversa não existe mais.',
  'Professional not found': 'Esse profissional não está mais disponível.',
  'User not found': 'Essa pessoa não está mais no Lebre.',
  'You already have a professional profile': 'Você já tem um perfil profissional.',
  'Finish or cancel your booked services before deleting the account':
    'Conclua ou cancele seus serviços marcados antes de excluir a conta.',
  'phone must be a Brazilian mobile number with area code': 'Informe um celular com DDD.',
};

/** What the person reads for an answer of the API that is an error. `raw` is its `message`: a text, or a list of invalid fields. */
export function errorText(status: number, raw: unknown): string {
  if (status === 429) return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.';
  if (status === 401) return 'Sua sessão acabou. Entre de novo.';
  const texts = (Array.isArray(raw) ? raw : [raw]).filter((text): text is string => typeof text === 'string');
  const readable = texts.map((text) => TRANSLATED[text] ?? (isEnglish(text) ? undefined : text)).filter(Boolean);
  if (readable.length) return readable.join('\n');
  if (Array.isArray(raw)) return 'Confira os dados e tente de novo.';
  return status === 404 ? GONE : GENERIC;
}

/** Words an English message of the API or of its validation always has one of, and a Portuguese one never does. */
const isEnglish = (text: string) =>
  /\b(the|this|that|is|are|not|must|should|be|your|you|already|invalid|unknown|internal|failed|could|with|before|cannot|missing|required|only|to)\b/i.test(
    text,
  );
