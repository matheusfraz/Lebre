-- Storage limits enforced by Supabase on every upload, including the signed upload links the API creates.
-- The API cannot check the bytes the app sends straight to Storage, so type and size live here.
-- Run once in the Supabase SQL editor (and again if the buckets are recreated).
-- Bucket names match SUPABASE_BUCKET_PUBLIC and SUPABASE_BUCKET_PRIVATE in apps/api/.env.

-- Profile photos: public bucket, images only, up to 2 MB.
UPDATE storage.buckets
SET public = true,
    file_size_limit = 2 * 1024 * 1024,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'public';

-- Order photos, chat photos, report images and verification documents: private bucket, images only, up to 5 MB.
UPDATE storage.buckets
SET public = false,
    file_size_limit = 5 * 1024 * 1024,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'private';
