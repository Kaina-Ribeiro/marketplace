// Vitest configuration with two lanes:
// - unit: pure code, no database (`*.test.ts`)
// - integration: real Postgres (`*.int.test.ts`), added together with the database
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const src = fileURLToPath(new URL('./src', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@': src,
      'server-only': fileURLToPath(new URL('./src/test/empty.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
          exclude: ['**/*.int.test.ts', '**/node_modules/**'],
          // `@/lib/env` validates process.env when imported. Unit tests never connect, but this
          // lets them import modules that read `env` (port 1 refuses any accidental connection).
          env: { APP_ENV: 'local', DATABASE_URL: 'postgres://unit:unit@127.0.0.1:1/unit' },
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['src/**/*.int.test.ts'],
          // Recreates this checkout's test database, migrates it and sets DATABASE_URL (see the file).
          globalSetup: ['src/test/integration-setup.ts'],
          // Files share one database: run them one after another.
          fileParallelism: false,
          testTimeout: 15_000,
        },
      },
    ],
  },
})
