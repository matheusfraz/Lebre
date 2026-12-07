# infra/supabase

Supabase configuration: sign-in providers (SMS, Google, Apple), Storage buckets (public for profiles; private for orders, chat and documents) and the PostGIS extension. Tables are created by the Prisma migrations in `apps/api/prisma`.

- `storage-buckets.sql`: file type and size limits for both buckets (images only; 2 MB public, 5 MB private). Run it in the SQL editor after creating the buckets. The private bucket must stay private: every file in it is read through short signed links created by the API.
