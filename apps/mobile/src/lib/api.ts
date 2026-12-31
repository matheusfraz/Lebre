import { ApiError } from './api-error';
import { demoRequest } from './demo';
import { env } from './env';
import { errorText } from './error-text';
import { type PhotoFile, shrinkPhoto } from './shrink-photo';
import { getAccessToken } from './supabase';

export { ApiError };

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
}

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return params.length ? `${path}?${params.join('&')}` : path;
}

const OFFLINE = 'Sem conexão com o Lebre. Confira sua internet e tente de novo.';
/** A read gives up sooner; a change may wait for the card company (the API gives it 75 s). */
const TIMEOUT_MS = { read: 20_000, write: 90_000 };

/** `fetch` that never waits forever, and fails with a message for the person instead of "Network request failed". */
async function request(url: string, init: RequestInit): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), init.method === 'GET' ? TIMEOUT_MS.read : TIMEOUT_MS.write);
  try {
    return await fetch(url, { ...init, signal: abort.signal });
  } catch (cause) {
    throw new Error(OFFLINE, { cause });
  } finally {
    clearTimeout(timer);
  }
}

/** The answer's JSON. Null when there is none, or when something on the way (a proxy, a hosting error page) answered in another format. */
async function readJson(res: Response) {
  const text = await res.text().catch(() => '');
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (cause) {
    if (res.ok) throw new Error(OFFLINE, { cause });
    return null;
  }
}

/** Calls the Lebre API with the Supabase access token. In demo mode it answers from local data. */
export async function api<T>(path: string, { method = 'GET', body, query }: RequestOptions = {}): Promise<T> {
  if (env.demo) return demoRequest<T>(method, path, body, query);

  const token = await getAccessToken();
  const res = await request(`${env.apiUrl}${withQuery(path, query)}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await readJson(res);
  if (!res.ok) {
    const message = errorText(res.status, data?.message);
    const code = typeof data?.code === 'string' ? data.code : undefined;
    const ban = code === 'account_banned' ? { reason: data.reason ?? undefined, supportEmail: data.supportEmail } : undefined;
    throw new ApiError(res.status, message, code, ban);
  }
  return data as T;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

/** A whole list, page by page (the API answers up to 100 at a time). */
export async function apiAll<T>(path: string, query: Query = {}): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const items = await api<T[]>(path, { query: { ...query, page, pageSize: PAGE_SIZE } });
    all.push(...items);
    if (env.demo || items.length < PAGE_SIZE) break;
  }
  return all;
}

/** The bytes of a local photo file. A failed read throws: its error text must never be uploaded as the photo. */
async function readLocalFile(fileUri: string): Promise<Blob> {
  const local = await fetch(fileUri);
  const blob = local.ok ? await local.blob() : null;
  if (!blob?.size) throw new Error(`Could not read the photo (${local.status}): ${fileUri}`);
  return blob;
}

/** Uploads a photo (its bytes, or a local file URI) to a signed Supabase Storage URL returned by the API. */
export async function uploadToSignedUrl(uploadUrl: string, file: PhotoFile, contentType = 'image/jpeg'): Promise<void> {
  if (env.demo) return;
  const body = typeof file === 'string' ? await readLocalFile(file) : file;
  const res = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body });
  if (!res.ok) {
    if (__DEV__) console.warn(`Photo upload failed: ${res.status} ${await res.text().catch(() => '')}`);
    throw new ApiError(res.status, 'Falha ao enviar a foto.');
  }
}

const PHOTO_UPLOAD_ERROR = 'Não conseguimos enviar a foto. Tente de novo.';

/**
 * Asks the API for a one-time upload link (`uploadUrlPath`, e.g. `/orders/photos/upload-url`), sends a
 * smaller copy of the photo there and returns its storage path. Any failure on the way reads the same to the person.
 */
export async function uploadPhoto(
  uploadUrlPath: string,
  fileUri: string,
  size?: { width: number; height: number },
  maxSide?: number,
): Promise<string> {
  try {
    const { path, uploadUrl } = await api<{ path: string; uploadUrl: string }>(uploadUrlPath, { method: 'POST' });
    await uploadToSignedUrl(uploadUrl, env.demo ? fileUri : await shrinkPhoto(fileUri, size, maxSide));
    return path;
  } catch (e) {
    if (__DEV__) console.warn(`Photo upload failed (${uploadUrlPath}):`, e);
    throw new Error(PHOTO_UPLOAD_ERROR, { cause: e });
  }
}
