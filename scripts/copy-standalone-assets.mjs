// Runs after `next build`: completes .next/standalone so it can start on its own.
// Next.js leaves out static files and anything read at runtime from disk, so this copies
// public/ (if any), .next/static/, the SQL migrations (read by src/db/migrate.ts) and the
// prototype's item art (read by the demo seed when SEED_ON_BOOT=1, src/features/demo/server/seed.ts)
// to the same relative paths. Local, CI and Docker all start the app as
// `node .next/standalone/server.js`.
import fs from 'node:fs'

const standalone = '.next/standalone'
const copies = [
  ['public', `${standalone}/public`],
  ['.next/static', `${standalone}/.next/static`],
  ['src/db/migrations', `${standalone}/src/db/migrations`],
  ['assets/demo', `${standalone}/assets/demo`],
]

for (const [from, to] of copies) {
  if (!fs.existsSync(from)) continue
  fs.rmSync(to, { recursive: true, force: true })
  fs.cpSync(from, to, { recursive: true })
  console.log(`copied ${from} → ${to}`)
}
