# integrations/supabase

Signed upload and download URLs for Supabase Storage (download links last 10 minutes; admin document links 5 minutes).

`supabase-auth-admin.service.ts` removes a Supabase Auth user when the account is deleted (service role key; a user already gone counts as done), and `magicLinkTokenHash` signs in the App Store review account without sending an e-mail (see `modules/auth`).

`storage-paths.ts` is the folder layout of the buckets: the API creates every object path, and checks that a path the app sends back has exactly the shape it created for that user or conversation. File type and size are enforced by the bucket settings in `infra/supabase/storage-buckets.sql`.
