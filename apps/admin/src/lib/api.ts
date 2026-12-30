import { env } from './env';
import { supabase } from './supabase';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Calls the Lebre API with the signed-in admin's token. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'Sessão encerrada');

  const res = await fetch(`${env.apiUrl}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: 'omit',
    cache: 'no-store',
  });
  const text = await res.text();
  const json = text ? (JSON.parse(text) as unknown) : null;
  if (!res.ok) {
    const body = (json ?? {}) as { message?: unknown; code?: unknown };
    const message = Array.isArray(body.message) ? body.message.join(', ') : String(body.message ?? res.statusText);
    throw new ApiError(res.status, message, typeof body.code === 'string' ? body.code : undefined);
  }
  return json as T;
}

/** A readable message for an error, in Portuguese where we know it. */
export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Sua sessão terminou. Entre de novo.';
    if (error.code === 'mfa_required') return 'Falta o código do aplicativo autenticador.';
    if (error.status === 403) return 'Esta conta não tem acesso.';
    // The punishments of an account say in Portuguese what stops them.
    if (error.status === 409 && !/^Esta (conta|punição|suspensão)/.test(error.message))
      return 'Isso já foi resolvido (talvez em outra aba).';
    return error.message;
  }
  if (error instanceof TypeError) return 'Não foi possível falar com a API. Ela está no ar?';
  return error instanceof Error ? error.message : 'Algo deu errado.';
}
