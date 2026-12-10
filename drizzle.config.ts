// drizzle-kit configuration: `pnpm db:generate` writes SQL migrations from src/db/schema into
// src/db/migrations. Migrations are applied by src/db/migrate.ts, never by drizzle-kit itself.
import fs from 'node:fs'
import { defineConfig } from 'drizzle-kit'

if (fs.existsSync('.env')) process.loadEnvFile?.('.env')

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
})
