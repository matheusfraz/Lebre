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

  async remove(): Promise<void> {}
}
