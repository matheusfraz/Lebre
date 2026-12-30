import { Injectable } from '@nestjs/common';
import type { BucketKind } from '../../src/integrations/supabase/supabase-storage.service';
import { TEST_SUPABASE_URL } from './test-env';

/** Stands in for Supabase Storage: same signatures, no network. URLs only echo the path. */
@Injectable()
export class FakeStorageService {
  async createUploadUrl(kind: BucketKind, path: string): Promise<{ path: string; uploadUrl: string }> {
    return { path, uploadUrl: `${TEST_SUPABASE_URL}/upload/${kind}/${path}` };
  }

  async createDownloadUrl(path: string): Promise<string> {
    return `${TEST_SUPABASE_URL}/download/${path}`;
  }

  publicUrl(path: string): string {
    return `${TEST_SUPABASE_URL}/public/${path}`;
  }

  /** Files said to be in the bucket, by path, with the day they were uploaded. */
  readonly files = new Map<string, Date>();

  async list(_kind: BucketKind, folder: string): Promise<{ name: string; createdAt: Date | null }[]> {
    const found = new Map<string, Date | null>();
    for (const [path, createdAt] of this.files) {
      if (!path.startsWith(`${folder}/`)) continue;
      const [name, ...rest] = path.slice(folder.length + 1).split('/');
      found.set(name, rest.length ? null : createdAt);
    }
    return [...found].map(([name, createdAt]) => ({ name, createdAt }));
  }

  async remove(_kind: BucketKind, paths: string[]): Promise<void> {
    for (const path of paths) this.files.delete(path);
  }
}
