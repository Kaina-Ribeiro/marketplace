// Unit tests for parseEnv. They pass plain objects and never touch process.env.
import { describe, expect, it } from 'vitest'
import { parseEnv } from './env'

/** Login variables that production must set (local has a default secret and no provider). */
const login = {
  BETTER_AUTH_SECRET: 'a-random-secret-of-at-least-32-characters',
  DISCORD_CLIENT_ID: 'discord-id',
  DISCORD_CLIENT_SECRET: 'discord-secret',
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
}

const ok = { DATABASE_URL: 'postgres://u:p@localhost:5445/marketplace', APP_ENV: 'local' }

/** Storage variables that staging and production must set (local has defaults). */
const storage = {
  S3_ENDPOINT: 'https://s3.example.test',
  S3_BUCKET: 'images',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
}

describe('parseEnv', () => {
  it('applies the local defaults', () => {
    expect(parseEnv(ok)).toEqual({
      appEnv: 'local',
      demoMode: false,
      siteUrl: 'http://localhost:3000',
      databaseUrl: ok.DATABASE_URL,
      runMigrationsOnBoot: false,
      seedOnBoot: false,
      storage: {
        endpoint: 'http://127.0.0.1:9445',
        region: 'us-east-1',
        bucket: 'marketplace-images',
        accessKeyId: 'marketplace',
        secretAccessKey: 'marketplace-secret',
        publicUrl: 'http://127.0.0.1:9445/marketplace-images',
        forcePathStyle: true,
      },
      auth: {
        secret: expect.stringMatching(/^.{32,}$/),
        discord: null,
        google: null,
        demoPassword: null,
      },
      orderWebhookUrl: null,
      building: false,
    })
  })

  it('knows when `next build` runs (NEXT_PHASE), when nothing of the store may be read', () => {
    expect(parseEnv({ ...ok, NEXT_PHASE: 'phase-production-build' }).building).toBe(true)
    expect(parseEnv({ ...ok, NEXT_PHASE: 'phase-production-server' }).building).toBe(false)
  })

  it('requires DATABASE_URL', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/)
  })

  it('accepts only Postgres URLs', () => {
    expect(() => parseEnv({ ...ok, DATABASE_URL: 'mysql://x' })).toThrow(/DATABASE_URL/)
    expect(parseEnv({ ...ok, DATABASE_URL: 'postgresql://u:p@h/db' }).databaseUrl).toBe(
      'postgresql://u:p@h/db',
    )
  })

  it('requires APP_ENV: a deploy that forgets it must not boot with the local rules', () => {
    expect(() => parseEnv({ DATABASE_URL: ok.DATABASE_URL })).toThrow(
      '- APP_ENV: is required (local, staging or production)',
    )
    expect(() => parseEnv({ ...ok, APP_ENV: ' ' })).toThrow(/APP_ENV: is required/)
  })

  it('rejects an unknown APP_ENV', () => {
    expect(() => parseEnv({ ...ok, APP_ENV: 'stage' })).toThrow(
      '- APP_ENV: must be local, staging or production',
    )
  })

  it('refuses DEMO_MODE=1 in production', () => {
    expect(() =>
      parseEnv({
        ...ok,
        APP_ENV: 'production',
        DEMO_MODE: '1',
        NEXT_PUBLIC_SITE_URL: 'https://x.com',
      }),
    ).toThrow('DEMO_MODE=1 is not allowed when APP_ENV=production')
  })

  it('allows DEMO_MODE=1 on staging', () => {
    const env = parseEnv({
      ...ok,
      ...storage,
      ...login,
      APP_ENV: 'staging',
      DEMO_MODE: '1',
      NEXT_PUBLIC_SITE_URL: 'https://x.com',
    })
    expect(env.demoMode).toBe(true)
  })

  it('turns SEED_ON_BOOT on outside production', () => {
    expect(parseEnv({ ...ok, SEED_ON_BOOT: '1' }).seedOnBoot).toBe(true)
    const staging = {
      ...ok,
      ...storage,
      ...login,
      APP_ENV: 'staging',
      NEXT_PUBLIC_SITE_URL: 'https://x.com',
    }
    expect(parseEnv({ ...staging, SEED_ON_BOOT: '1' }).seedOnBoot).toBe(true)
    expect(() => parseEnv({ ...ok, SEED_ON_BOOT: 'yes' })).toThrow(/SEED_ON_BOOT/)
  })

  it('refuses SEED_ON_BOOT=1 in production: demo data never reaches real customers', () => {
    expect(() =>
      parseEnv({
        ...ok,
        ...storage,
        APP_ENV: 'production',
        SEED_ON_BOOT: '1',
        NEXT_PUBLIC_SITE_URL: 'https://x.com',
      }),
    ).toThrow('SEED_ON_BOOT=1 is not allowed when APP_ENV=production')
  })

  it('requires an https site URL outside local', () => {
    expect(() => parseEnv({ ...ok, APP_ENV: 'staging' })).toThrow(/NEXT_PUBLIC_SITE_URL.*https/)
  })

  it('trims values and drops the trailing slash of the site URL', () => {
    const env = parseEnv({
      ...ok,
      ...storage,
      ...login,
      NEXT_PUBLIC_SITE_URL: ' https://x.com/ ',
      APP_ENV: ' staging ',
    })
    expect(env.siteUrl).toBe('https://x.com')
    expect(env.appEnv).toBe('staging')
  })

  it('treats an empty flag as unset and rejects anything but 0 or 1', () => {
    expect(parseEnv({ ...ok, DEMO_MODE: '' }).demoMode).toBe(false)
    expect(() => parseEnv({ ...ok, DEMO_MODE: 'yes' })).toThrow(/DEMO_MODE/)
  })

  it('reports every problem in one error', () => {
    let message = ''
    try {
      parseEnv({ APP_ENV: 'stage' })
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toMatch(/^Invalid environment:/)
    expect(message).toContain('DATABASE_URL')
    expect(message).toContain('APP_ENV')
  })

  it('derives the local public image URL from the endpoint and bucket', () => {
    const env = parseEnv({ ...ok, S3_ENDPOINT: 'http://localhost:9999/', S3_BUCKET: 'bkt' })
    expect(env.storage.endpoint).toBe('http://localhost:9999')
    expect(env.storage.publicUrl).toBe('http://localhost:9999/bkt')
  })

  it('requires every storage variable outside local', () => {
    let message = ''
    try {
      parseEnv({ ...ok, APP_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://x.com' })
    } catch (error) {
      message = (error as Error).message
    }
    for (const name of Object.keys(storage)) {
      expect(message).toContain(`${name}: is required when APP_ENV=production`)
    }
  })

  it('does not require S3_PUBLIC_URL outside local: pages load images from this site', () => {
    const env = parseEnv({
      ...ok,
      ...storage,
      ...login,
      APP_ENV: 'staging',
      NEXT_PUBLIC_SITE_URL: 'https://x.com',
    })
    expect(env.storage.publicUrl).toBe('https://s3.example.test/images')
  })

  it('accepts the storage of a remote stage and drops trailing slashes', () => {
    const env = parseEnv({
      ...ok,
      ...storage,
      ...login,
      S3_PUBLIC_URL: 'https://images.example.test/',
      S3_REGION: 'sa-east-1',
      S3_FORCE_PATH_STYLE: '0',
      APP_ENV: 'production',
      NEXT_PUBLIC_SITE_URL: 'https://x.com',
    })
    expect(env.storage).toEqual({
      endpoint: 'https://s3.example.test',
      region: 'sa-east-1',
      bucket: 'images',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      publicUrl: 'https://images.example.test',
      forcePathStyle: false,
    })
  })

  it('requires an https public image URL outside local', () => {
    expect(() =>
      parseEnv({
        ...ok,
        ...storage,
        S3_PUBLIC_URL: 'http://images.example.test',
        APP_ENV: 'staging',
        NEXT_PUBLIC_SITE_URL: 'https://x.com',
      }),
    ).toThrow(/S3_PUBLIC_URL: must use https/)
  })

  it('rejects a bucket name S3 would refuse', () => {
    expect(() => parseEnv({ ...ok, S3_BUCKET: 'Bad_Bucket' })).toThrow(/S3_BUCKET/)
  })
})

describe('parseEnv: login', () => {
  const staging = {
    ...ok,
    ...storage,
    APP_ENV: 'staging',
    NEXT_PUBLIC_SITE_URL: 'https://x.com',
  }

  it('reads the secret, both providers and the demo password', () => {
    expect(parseEnv({ ...ok, ...login, DEMO_PASSWORD: 'demo-password' }).auth).toEqual({
      secret: login.BETTER_AUTH_SECRET,
      discord: { clientId: 'discord-id', clientSecret: 'discord-secret' },
      google: { clientId: 'google-id', clientSecret: 'google-secret' },
      demoPassword: 'demo-password',
    })
  })

  it('requires the secret outside local, where the default one would let anyone sign a cookie', () => {
    expect(() => parseEnv(staging)).toThrow(
      '- BETTER_AUTH_SECRET: is required when APP_ENV=staging',
    )
  })

  it('refuses a short secret', () => {
    expect(() => parseEnv({ ...ok, BETTER_AUTH_SECRET: 'short' })).toThrow(
      '- BETTER_AUTH_SECRET: must have at least 32 characters',
    )
  })

  it('needs no provider on staging', () => {
    const { auth } = parseEnv({ ...staging, BETTER_AUTH_SECRET: login.BETTER_AUTH_SECRET })
    expect(auth.discord).toBeNull()
    expect(auth.google).toBeNull()
  })

  it('refuses half a provider anywhere', () => {
    expect(() => parseEnv({ ...ok, DISCORD_CLIENT_ID: 'id' })).toThrow(
      'DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET must be set together',
    )
    expect(() => parseEnv({ ...ok, GOOGLE_CLIENT_SECRET: 'secret' })).toThrow(
      'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together',
    )
  })

  it('requires the secret and both providers in production', () => {
    const production = { ...staging, APP_ENV: 'production' }
    for (const name of Object.keys(login)) {
      expect(() => parseEnv({ ...production, ...login, [name]: '' })).toThrow(
        `- ${name}: is required when APP_ENV=production`,
      )
    }
    expect(parseEnv({ ...production, ...login }).auth.google).not.toBeNull()
  })

  it('refuses a demo password in production, and a short one anywhere', () => {
    expect(() =>
      parseEnv({ ...staging, ...login, APP_ENV: 'production', DEMO_PASSWORD: 'demo-password' }),
    ).toThrow('- DEMO_PASSWORD: is not allowed when APP_ENV=production')
    expect(() => parseEnv({ ...ok, DEMO_PASSWORD: '1234' })).toThrow(
      '- DEMO_PASSWORD: must have at least 8 characters',
    )
  })
})

describe('parseEnv: the notice of a paid order', () => {
  const staging = {
    ...ok,
    ...storage,
    ...login,
    APP_ENV: 'staging',
    NEXT_PUBLIC_SITE_URL: 'https://x.com',
  }
  const webhook = 'https://discord.com/api/webhooks/123/the-token_1'

  it('is optional on every stage', () => {
    for (const APP_ENV of ['local', 'staging', 'production']) {
      expect(parseEnv({ ...staging, APP_ENV }).orderWebhookUrl).toBeNull()
    }
  })

  it('outside local is only the address of a Discord webhook', () => {
    const read = (value: string) => parseEnv({ ...staging, DISCORD_WEBHOOK_PEDIDOS: value })
    expect(read(webhook).orderWebhookUrl).toBe(webhook)
    for (const wrong of [
      'https://discord.com/channels/123/456',
      'https://discord.com.evil.example/api/webhooks/123/the-token_1',
      'http://discord.com/api/webhooks/123/the-token_1',
    ]) {
      expect(() => read(wrong)).toThrow(
        '- DISCORD_WEBHOOK_PEDIDOS: must be the address of a Discord webhook',
      )
    }
  })

  it('never puts the secret in the error', () => {
    for (const APP_ENV of ['local', 'staging']) {
      let message = ''
      try {
        parseEnv({ ...staging, APP_ENV, DISCORD_WEBHOOK_PEDIDOS: 'ftp://x/the-token_1' })
      } catch (error) {
        message = (error as Error).message
      }
      expect(message).toContain('DISCORD_WEBHOOK_PEDIDOS')
      expect(message).not.toContain('the-token_1')
    }
  })
})
