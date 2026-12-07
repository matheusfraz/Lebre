/**
 * End-to-end tests: the whole API (AppModule) against a separate Postgres database,
 * `<DATABASE_URL database>_test`, recreated before every run. Needs the local database up (`pnpm db:up`).
 * @type {import('jest').Config}
 */
module.exports = {
  rootDir: '.',
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  testEnvironment: 'node',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/test/tsconfig.json' }],
  },
  // The source imports the generated Prisma client with `.js` extensions (nodenext).
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  globalSetup: '<rootDir>/test/support/global-setup.ts',
  setupFiles: ['<rootDir>/test/support/setup-env.ts'],
  // One database for every file: run the files one after another.
  maxWorkers: 1,
  testTimeout: 30_000,
};
