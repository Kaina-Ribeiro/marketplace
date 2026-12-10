import 'server-only'

// Boot checks, run once by src/instrumentation.ts when the Node.js server starts:
// 1. validate the environment (a bad value stops the boot with an "Invalid environment:" list);
// 2. apply pending migrations when RUN_MIGRATIONS_ON_BOOT=1 (the Docker image sets it);
// 3. write the demo seed when SEED_ON_BOOT=1 (staging only; refused in production by src/lib/env.ts
//    and again by the seed). It is made of upserts, so every boot restores the demo rows and
//    uploads only the images that are missing. Re-running it on staging = redeploying the app.
// Any failure exits the process: a broken deploy must crash, so the deploy's health check
// sees it instead of a half-working site.

/** Validates the environment, migrates and seeds as configured; exits with code 1 on any failure. */
export async function runBootChecks(): Promise<void> {
  try {
    const { env } = await import('@/lib/env')
    if (env.runMigrationsOnBoot) {
      const { runMigrations } = await import('@/db/migrate')
      await runMigrations(env.databaseUrl)
      console.log('[boot] migrations are up to date')
    }
    if (env.seedOnBoot) {
      const { seedDemo } = await import('@/features/demo/server/seed')
      const summary = await seedDemo()
      console.log(
        `[boot] demo seed is in place: ${summary.categories} categories, ${summary.items} items, ` +
          `${summary.kits} kit, ${summary.users} accounts`,
      )
    }
  } catch (error) {
    console.error('[boot] startup check failed:', error instanceof Error ? error.message : error)
    process.exit(1)
  }
}

/** Starts what the server does by itself while it lives: the routine of the orders. */
export async function startRoutines(): Promise<void> {
  const { startOrderRoutine } = await import('@/features/orders/server/routine')
  startOrderRoutine()
}
