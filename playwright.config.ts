// Playwright end-to-end tests (e2e/): builds the app, boots it like production against an
// empty database (it migrates itself), then writes the demo data (e2e/seed-database.ts) and
// checks it at a phone width (375 px) and a desktop width (1440 px). A second server of the same
// build and database runs in demo mode, for the demo login (e2e/login.spec.ts). The order pages
// (e2e/order.spec.ts) and the purchases (e2e/checkout.spec.ts) write orders and stock, so they run last,
// one width after the other. `iphone` and `android` are real phones (touch, size, and WebKit for the
// iPhone): they repeat only the focus rings (e2e/focus.spec.ts), the way to the Pix (e2e/phone.spec.ts) and
// the panel (e2e/panel.spec.ts), which its people use on the phone.
import { defineConfig, devices, type Project } from '@playwright/test'

const port = 3100
const demoPort = 3101
const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')

/** The environment of one server; nothing of the login or of Discord comes from the developer's .env. */
const serverEnv = (serverPort: number) => ({
  PORT: String(serverPort),
  HOSTNAME: '127.0.0.1',
  APP_ENV: 'local',
  DEMO_MODE: '0',
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${serverPort}`,
  RUN_MIGRATIONS_ON_BOOT: '1',
  DATABASE_URL: `${adminBase}/marketplace_e2e`,
  DISCORD_CLIENT_ID: '',
  DISCORD_CLIENT_SECRET: '',
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  // The tests never write in a real channel.
  DISCORD_WEBHOOK_PEDIDOS: '',
})

const phone = { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } }
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }
const iphone = devices['iPhone 14']
const android = devices['Pixel 7']
const focusRings = /focus\.spec\.ts/
const onPhones = /phone\.spec\.ts/
const orderPages = /order\.spec\.ts/
const purchases = /checkout\.spec\.ts/
const panel = /panel\.spec\.ts/
const inTurn = [orderPages, purchases, onPhones, panel]

/** The public pages and the orders: about half of the time. */
const firstHalf: Project[] = [
  { name: 'mobile', testIgnore: inTurn, use: phone },
  { name: 'desktop', testIgnore: inTurn, use: desktop },
  { name: 'iphone', testMatch: focusRings, use: iphone },
  { name: 'android', testMatch: focusRings, use: android },
  {
    name: 'order-mobile',
    testMatch: orderPages,
    dependencies: ['mobile', 'desktop', 'iphone', 'android'],
    use: phone,
  },
  { name: 'order-desktop', testMatch: orderPages, dependencies: ['order-mobile'], use: desktop },
]

/** The purchases, the phones and the panel, one after the other; `after` is who runs before them. */
const secondHalf = (after: string[]): Project[] => [
  { name: 'checkout-mobile', testMatch: purchases, dependencies: after, use: phone },
  {
    name: 'checkout-desktop',
    testMatch: purchases,
    dependencies: ['checkout-mobile'],
    use: desktop,
  },
  { name: 'phone-iphone', testMatch: onPhones, dependencies: ['checkout-desktop'], use: iphone },
  { name: 'phone-android', testMatch: onPhones, dependencies: ['phone-iphone'], use: android },
  { name: 'panel-desktop', testMatch: panel, dependencies: ['phone-android'], use: desktop },
  { name: 'panel-iphone', testMatch: panel, dependencies: ['panel-desktop'], use: iphone },
  { name: 'panel-android', testMatch: panel, dependencies: ['panel-iphone'], use: android },
]

/**
 * The CI runs each half in a machine of its own (`E2E_HALF` in .github/workflows/ci.yml), with its own database,
 * storage and servers. Without it, `pnpm e2e` runs everything. A new project goes into one of the halves.
 */
function projects(half = process.env.E2E_HALF): Project[] {
  if (!half) return [...firstHalf, ...secondHalf(['order-desktop'])]
  if (half === '1') return firstHalf
  if (half === '2') return secondHalf([])
  throw new Error(`E2E_HALF is "${half}": it is 1, 2 or not set.`)
}

export default defineConfig({
  testDir: 'e2e',
  // Runs after the web server booted on the empty database: the demo data for the home tests.
  globalSetup: './e2e/seed-database.ts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // WebKit takes three times as long there: a test of the panel on the iPhone needs more than 20 s.
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: process.env.CI ? 10_000 : 5_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://127.0.0.1:${port}` },
  projects: projects(),
  // Started one after the other: the second one uses the first one's build and migrated database.
  webServer: [
    {
      // Fresh empty database first (see e2e/reset-database.ts), then build and boot like production.
      command: 'tsx e2e/reset-database.ts && pnpm build && pnpm start',
      url: `http://127.0.0.1:${port}/api/health`,
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: 'pipe',
      env: serverEnv(port),
    },
    {
      command: 'pnpm start',
      url: `http://127.0.0.1:${demoPort}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...serverEnv(demoPort),
        DEMO_MODE: '1',
        // Made up: the tests answer in Discord's place.
        DISCORD_CLIENT_ID: 'e2e-discord-id',
        DISCORD_CLIENT_SECRET: 'e2e-discord-secret',
      },
    },
  ],
})
