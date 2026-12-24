import type { SupabaseStorageService } from './supabase-storage.service';

/**
 * A person as the API answers them: the stored path of the profile photo becomes the address the app shows,
 * or null while they have none. Used wherever a list or a detail carries the other side's name and photo.
 */
export function withPhotoUrl<T extends { photoPath: string | null }>(storage: Pick<SupabaseStorageService, 'publicUrl'>, person: T) {
  const { photoPath, ...rest } = person;
  return { ...rest, photoUrl: photoPath ? storage.publicUrl(photoPath) : null };
}
