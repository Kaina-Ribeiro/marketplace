// Part of `pnpm db:up`: creates the local image bucket (S3_BUCKET, read from .env if present) and
// makes its objects publicly readable. Safe to run again. Local development only: the staging and
// production buckets are created by the app on boot or by the host.
// Runs with the `react-server` condition so the 'server-only' import resolves outside Next.js.
import { ensureBucket } from '../src/features/media/server/storage'
import { env } from '../src/lib/env'

try {
  await ensureBucket()
  console.log(`Storage bucket "${env.storage.bucket}" is ready at ${env.storage.endpoint}.`)
} catch (error) {
  console.error('Storage setup failed:', error)
  process.exitCode = 1
}
