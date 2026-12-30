import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessRules } from '../../config/business-rules';

export type BucketKind = 'public' | 'private';

/**
 * Thin client for Supabase Storage. The app uploads files directly to Storage using
 * a one-time signed URL created here; the API only stores the object path.
 */
@Injectable()
export class SupabaseStorageService {
  private readonly logger = new Logger(SupabaseStorageService.name);
  private readonly baseUrl: string;
  private readonly serviceKey?: string;
  private readonly buckets: Record<BucketKind, string>;

  constructor(config: ConfigService) {
    this.baseUrl = `${config.getOrThrow<string>('SUPABASE_URL').replace(/\/$/, '')}/storage/v1`;
    this.serviceKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    this.buckets = {
      public: config.get<string>('SUPABASE_BUCKET_PUBLIC', 'public'),
      private: config.get<string>('SUPABASE_BUCKET_PRIVATE', 'private'),
    };
  }

  /** Signed URL the app can PUT a file to, once. */
  async createUploadUrl(kind: BucketKind, path: string): Promise<{ path: string; uploadUrl: string }> {
    const body = await this.request<{ url: string }>('POST', `/object/upload/sign/${this.buckets[kind]}/${path}`);
    return { path, uploadUrl: `${this.baseUrl}${body.url}` };
  }

  /**
   * Temporary download URL for private files (order photos, chat, documents). Short-lived:
   * the app asks for the screen again when it needs the files.
   * File type and size are enforced by the bucket settings (infra/supabase/storage-buckets.sql).
   */
  async createDownloadUrl(path: string, expiresInSeconds: number = BusinessRules.DOWNLOAD_URL_TTL_SECONDS): Promise<string> {
    const body = await this.request<{ signedURL: string }>('POST', `/object/sign/${this.buckets.private}/${path}`, {
      expiresIn: expiresInSeconds,
    });
    return `${this.baseUrl}${body.signedURL}`;
  }

  publicUrl(path: string): string {
    return `${this.baseUrl}/object/public/${this.buckets.public}/${path}`;
  }

  async remove(kind: BucketKind, paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    await this.request('DELETE', `/object/${this.buckets[kind]}`, { prefixes: paths });
  }

  /** What is directly inside a folder: files and, without a date, other folders. */
  async list(kind: BucketKind, folder: string): Promise<{ name: string; createdAt: Date | null }[]> {
    const limit = 100;
    const all: { name: string; createdAt: Date | null }[] = [];
    for (let offset = 0; ; offset += limit) {
      const page = await this.request<{ name: string; created_at: string | null }[]>('POST', `/object/list/${this.buckets[kind]}`, {
        prefix: folder,
        limit,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      });
      all.push(...page.map((f) => ({ name: f.name, createdAt: f.created_at ? new Date(f.created_at) : null })));
      if (page.length < limit) return all;
    }
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.serviceKey) {
      throw new InternalServerErrorException('Storage is not configured (SUPABASE_SERVICE_ROLE_KEY)');
    }
    const headers: Record<string, string> = { Authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey };
    // Storage answers 400 to a JSON content type with an empty body (the upload link request has none).
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      this.logger.error(`Storage ${method} ${path} failed: ${response.status} ${await response.text()}`);
      throw new InternalServerErrorException('Storage request failed');
    }
    return (await response.json()) as T;
  }
}
