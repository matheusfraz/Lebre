import { ApiError } from './api-error';
import { demoRequest } from './demo';
import { env } from './env';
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

/** Calls the Lebre API with the Supabase access token. In demo mode it answers from local data. */
export async function api<T>(path: string, { method = 'GET', body, query }: RequestOptions = {}): Promise<T> {
  if (env.demo) return demoRequest<T>(method, path, body, query);

  const token = await getAccessToken();
  const res = await fetch(`${env.apiUrl}${withQuery(path, query)}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const raw = data?.message;
    const message = Array.isArray(raw) ? raw.join('\n') : (raw ?? 'Não foi possível concluir. Tente de novo.');
    throw new ApiError(res.status, message, typeof data?.code === 'string' ? data.code : undefined);
  }
  return data as T;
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
export async function uploadPhoto(uploadUrlPath: string, fileUri: string, size?: { width: number; height: number }): Promise<string> {
  try {
    const { path, uploadUrl } = await api<{ path: string; uploadUrl: string }>(uploadUrlPath, { method: 'POST' });
    await uploadToSignedUrl(uploadUrl, env.demo ? fileUri : await shrinkPhoto(fileUri, size));
    return path;
  } catch (e) {
    if (__DEV__) console.warn(`Photo upload failed (${uploadUrlPath}):`, e);
    throw new Error(PHOTO_UPLOAD_ERROR, { cause: e });
  }
}
