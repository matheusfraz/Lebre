# src/config

- `env.validation.ts`: reads and validates environment variables; the API does not start if a required one is missing. In production the Supabase, Asaas and encryption secrets are required.
- `business-rules.ts`: the numbers that define how Lebre works (5 quotes, 3 or 6 slots, 2 h waves, 4 h deadline, cities served, request limits...).
