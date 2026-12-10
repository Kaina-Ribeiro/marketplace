import 'server-only'

// Environment variables: the only module in src/ that reads process.env (design D3.6).
// Every variable is trimmed, validated and typed here, once, when the server boots
// (src/instrumentation.ts imports this module). A bad value stops the boot with one readable
// message listing every problem. Later phases add their variables to the same schema.
import { z } from 'zod'

/** Where the app runs: a developer machine, the staging test stage, or production. */
export type AppEnv = 'local' | 'staging' | 'production'

/** The validated configuration the rest of the code reads instead of process.env. */
export type Env = {
  /** Which stage this is (required); drives the demo rules and the site URL check. */
  appEnv: AppEnv
  /** Demo data and shortcuts on (`DEMO_MODE=1`); refused in production. */
  demoMode: boolean
  /** Public base URL of the site, without a trailing slash. */
  siteUrl: string
  /** Postgres connection string. */
  databaseUrl: string
  /** Apply pending migrations when the server starts (the Docker image sets it). */
  runMigrationsOnBoot: boolean
  /** Write the demo seed when the server starts (`SEED_ON_BOOT=1`, staging); refused in production. */
  seedOnBoot: boolean
  /** S3-compatible object storage for item images (features/media/server only). */
  storage: StorageEnv
  /**
   * Address of the Discord webhook that tells the seller about a paid order
   * (`DISCORD_WEBHOOK_PEDIDOS`, docs/SETUP.md); null sends nothing. A secret: whoever has it
   * can write in that channel. Never log it.
   */
  orderWebhookUrl: string | null
  /** Login: session secret, Discord, Google and the demo password (features/auth, demo seed). */
  auth: AuthEnv
  /**
   * True while `next build` runs (`NEXT_PHASE`, set by Next.js). The build has no database and not the deploy's
   * own variables (the Dockerfile's placeholders): a page it would draw reads nothing then (src/lib/store-cache.ts).
   */
  building: boolean
}

/** The keys of one login provider's app (docs/SETUP.md). */
export type ProviderKeys = { clientId: string; clientSecret: string }

/** Login settings. A provider without keys is not offered on the login page. */
export type AuthEnv = {
  /** Signs the session and login cookies (`BETTER_AUTH_SECRET`). */
  secret: string
  /** Discord app keys; null when not configured (never in production). */
  discord: ProviderKeys | null
  /** Google OAuth client keys; null when not configured (never in production). */
  google: ProviderKeys | null
  /**
   * Password of the three seed accounts (`DEMO_PASSWORD`): `pnpm seed` stores its hash, and it
   * works only with `DEMO_MODE=1`. Refused in production.
   */
  demoPassword: string | null
}

/** Where item images are stored and served from. Local defaults match docker-compose.yml. */
export type StorageEnv = {
  /** S3 API base URL, without a trailing slash. */
  endpoint: string
  /** Signing region; S3-compatible stores accept any value, `us-east-1` by default. */
  region: string
  /** Bucket that holds every image. */
  bucket: string
  /** Access key with read and write rights on the bucket. */
  accessKeyId: string
  /** Secret of that access key. */
  secretAccessKey: string
  /**
   * Public base URL of the bucket, no trailing slash. Unused since task 1.5 (images go through the
   * site's /imagens route), so it is optional everywhere and staging does not set it; the field
   * stays until local and the tests stop reading it.
   */
  publicUrl: string
  /** Address the bucket as `<endpoint>/<bucket>` instead of `<bucket>.<endpoint>`. */
  forcePathStyle: boolean
}

/** Storage defaults used only when APP_ENV=local: the RustFS container of docker-compose.yml. */
const localStorageDefaults = {
  S3_ENDPOINT: 'http://127.0.0.1:9445',
  S3_BUCKET: 'marketplace-images',
  S3_ACCESS_KEY_ID: 'marketplace',
  S3_SECRET_ACCESS_KEY: 'marketplace-secret',
} as const

/** Signs cookies only when APP_ENV=local; every other stage must set BETTER_AUTH_SECRET. */
const localAuthSecret = 'marketplace-local-development-secret-not-for-any-deploy'

/** Login variables that production must set. */
const productionLoginNames = [
  'DISCORD_CLIENT_ID',
  'DISCORD_CLIENT_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
] as const

/** Storage variables without a default outside local, in the order errors list them. */
const remoteStorageNames = [
  'S3_ENDPOINT',
  'S3_BUCKET',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
] as const

/** A `0`/`1` switch; unset means off. */
const flag = z
  .enum(['0', '1'], { error: 'must be 0 or 1' })
  .default('0')
  .transform((value) => value === '1')

/** What Discord gives in "Copy Webhook URL". */
const discordWebhook =
  /^https:[/][/](?:[a-z]+[.])?discord(?:app)?[.]com[/]api[/]webhooks[/][0-9]+[/][a-zA-Z0-9_-]+$/

/** An optional http(s) URL with its trailing slashes removed. */
const optionalUrl = z
  .url({ protocol: /^https?$/, error: 'must be an http(s) URL' })
  .transform((url) => url.replace(/\/+$/, ''))
  .optional()

const schema = z
  .object({
    DATABASE_URL: z
      .string({ error: 'is required' })
      .regex(/^postgres(ql)?:\/\//, 'must start with postgres:// or postgresql://'),
    // No default on purpose: a deploy that forgets APP_ENV must fail to boot, not run with the
    // local rules (http allowed, storage on 127.0.0.1).
    APP_ENV: z.enum(['local', 'staging', 'production'], {
      error: (issue) =>
        issue.input === undefined
          ? 'is required (local, staging or production)'
          : 'must be local, staging or production',
    }),
    DEMO_MODE: flag,
    NEXT_PUBLIC_SITE_URL: z
      .url({ protocol: /^https?$/, error: 'must be an http(s) URL' })
      .default('http://localhost:3000')
      .transform((url) => url.replace(/\/+$/, '')),
    RUN_MIGRATIONS_ON_BOOT: flag,
    SEED_ON_BOOT: flag,
    S3_ENDPOINT: optionalUrl,
    S3_REGION: z.string().default('us-east-1'),
    S3_BUCKET: z
      .string()
      .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, 'must be a valid S3 bucket name')
      .optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_PUBLIC_URL: optionalUrl,
    // Path style (`<endpoint>/<bucket>`) works with every S3-compatible store we may use.
    S3_FORCE_PATH_STYLE: z
      .enum(['0', '1'], { error: 'must be 0 or 1' })
      .default('1')
      .transform((value) => value === '1'),
    BETTER_AUTH_SECRET: z.string().min(32, 'must have at least 32 characters').optional(),
    DISCORD_CLIENT_ID: z.string().optional(),
    DISCORD_CLIENT_SECRET: z.string().optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    DISCORD_WEBHOOK_PEDIDOS: optionalUrl,
    DEMO_PASSWORD: z.string().min(8, 'must have at least 8 characters').optional(),
  })
  .superRefine((value, ctx) => {
    if (value.APP_ENV === 'production' && value.DEMO_MODE) {
      ctx.addIssue({
        code: 'custom',
        path: ['DEMO_MODE'],
        message: 'DEMO_MODE=1 is not allowed when APP_ENV=production',
      })
    }
    if (value.APP_ENV === 'production' && value.SEED_ON_BOOT) {
      ctx.addIssue({
        code: 'custom',
        path: ['SEED_ON_BOOT'],
        message: 'SEED_ON_BOOT=1 is not allowed when APP_ENV=production',
      })
    }
    if (value.APP_ENV !== 'local' && !value.NEXT_PUBLIC_SITE_URL.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['NEXT_PUBLIC_SITE_URL'],
        message: `must use https when APP_ENV=${value.APP_ENV}`,
      })
    }
    if (value.APP_ENV !== 'local') {
      // No storage default is safe outside a developer machine: each stage sets its own.
      for (const name of remoteStorageNames) {
        if (!value[name]) {
          ctx.addIssue({
            code: 'custom',
            path: [name],
            message: `is required when APP_ENV=${value.APP_ENV}`,
          })
        }
      }
      // An http image on an https page is blocked as mixed content.
      if (value.S3_PUBLIC_URL && !value.S3_PUBLIC_URL.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['S3_PUBLIC_URL'],
          message: `must use https when APP_ENV=${value.APP_ENV}`,
        })
      }
    }
    // In local it may also be a server of the developer's own. Anywhere else, a wrong paste (such as the
    // address of the channel) would only show in the first sale.
    const webhook = value.DISCORD_WEBHOOK_PEDIDOS
    if (value.APP_ENV !== 'local' && webhook && !discordWebhook.test(webhook)) {
      ctx.addIssue({
        code: 'custom',
        path: ['DISCORD_WEBHOOK_PEDIDOS'],
        message: 'must be the address of a Discord webhook',
      })
    }
    if (value.APP_ENV !== 'local' && !value.BETTER_AUTH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['BETTER_AUTH_SECRET'],
        message: `is required when APP_ENV=${value.APP_ENV}`,
      })
    }
    for (const provider of ['DISCORD', 'GOOGLE'] as const) {
      const id = `${provider}_CLIENT_ID` as const
      const secret = `${provider}_CLIENT_SECRET` as const
      if (!value[id] !== !value[secret]) {
        ctx.addIssue({
          code: 'custom',
          path: [value[id] ? secret : id],
          message: `${id} and ${secret} must be set together`,
        })
      }
    }
    if (value.APP_ENV === 'production') {
      for (const name of productionLoginNames) {
        if (!value[name]) {
          ctx.addIssue({
            code: 'custom',
            path: [name],
            message: 'is required when APP_ENV=production',
          })
        }
      }
      if (value.DEMO_PASSWORD) {
        ctx.addIssue({
          code: 'custom',
          path: ['DEMO_PASSWORD'],
          message: 'is not allowed when APP_ENV=production',
        })
      }
    }
  })

/** Both keys of a provider, or null when it is not configured. */
function providerKeys(clientId?: string, clientSecret?: string): ProviderKeys | null {
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

/** Trims every value and drops empty ones, so `DEMO_MODE=` behaves like an unset variable. */
function normalize(source: Record<string, string | undefined>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [name, raw] of Object.entries(source)) {
    const value = raw?.trim()
    if (value) result[name] = value
  }
  return result
}

/**
 * Validates raw environment variables and returns the typed configuration.
 *
 * Pure (takes the source as an argument) so tests never touch process.env. Throws one `Error`
 * starting with `Invalid environment:` and listing each problem as `- NAME: reason`.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(normalize(source))
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `- ${issue.path.join('.')}: ${issue.message}`)
    throw new Error(`Invalid environment:\n${lines.join('\n')}`)
  }
  const value = result.data
  // Outside local every storage variable was checked above; in local the defaults fill gaps.
  const endpoint = value.S3_ENDPOINT ?? localStorageDefaults.S3_ENDPOINT
  const bucket = value.S3_BUCKET ?? localStorageDefaults.S3_BUCKET
  return {
    appEnv: value.APP_ENV,
    demoMode: value.DEMO_MODE,
    siteUrl: value.NEXT_PUBLIC_SITE_URL,
    databaseUrl: value.DATABASE_URL,
    runMigrationsOnBoot: value.RUN_MIGRATIONS_ON_BOOT,
    seedOnBoot: value.SEED_ON_BOOT,
    storage: {
      endpoint,
      region: value.S3_REGION,
      bucket,
      accessKeyId: value.S3_ACCESS_KEY_ID ?? localStorageDefaults.S3_ACCESS_KEY_ID,
      secretAccessKey: value.S3_SECRET_ACCESS_KEY ?? localStorageDefaults.S3_SECRET_ACCESS_KEY,
      publicUrl: value.S3_PUBLIC_URL ?? `${endpoint}/${bucket}`,
      forcePathStyle: value.S3_FORCE_PATH_STYLE,
    },
    orderWebhookUrl: value.DISCORD_WEBHOOK_PEDIDOS ?? null,
    auth: {
      secret: value.BETTER_AUTH_SECRET ?? localAuthSecret,
      discord: providerKeys(value.DISCORD_CLIENT_ID, value.DISCORD_CLIENT_SECRET),
      google: providerKeys(value.GOOGLE_CLIENT_ID, value.GOOGLE_CLIENT_SECRET),
      demoPassword: value.DEMO_PASSWORD ?? null,
    },
    building: source.NEXT_PHASE === 'phase-production-build',
  }
}

/** The app's configuration, validated once when this module is first imported. */
export const env: Env = parseEnv(process.env)
