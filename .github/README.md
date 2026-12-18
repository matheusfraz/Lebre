# .github

GitHub configuration.

- `workflows/ci.yml`: on every pull request and every push to `main`: Prettier, ESLint, types, the API tests (on a Postgres + PostGIS started for the run), the API build and an Android bundle of the app. App builds for the stores run on EAS.
