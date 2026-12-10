# Marketplace

A complete online store for in-game items, shown here as **Baú Estelar**, a made-up shop that sells items
of **Orbelia**, a made-up online game. Buyers log in with Discord or Google, pay with Pix, receive the item
by in-game mail and talk to the seller in a chat per order. One Next.js app holds the store, the seller's
and the owner's panel, and the API. The interface is in Brazilian Portuguese.

Every name, person, item and picture of the demo is fictional. The item art is drawn from simple SVG
shapes by `pnpm demo:art`.

## Features

- **Store:** home with best sellers and categories, catalog with filters and search, item and kit pages,
  light and dark themes, mobile first.
- **Login:** Discord and Google (Better Auth); a demo login with seed accounts in demo mode.
- **Checkout:** the buyer's in-game nick, Pix payment page with expiry, stock held while the Pix is open.
- **Orders:** a chat per order with photos, status from paid to shipped to delivered, automatic confirmation,
  reviews after delivery.
- **Panel:** orders, items and kits with images, store data and legal texts, best sellers, people and roles.
- **Notices:** an optional Discord webhook tells the seller about each paid order.
- **Production-ready:** Docker image (non-root, health check), migrations on boot, security headers and
  CSP, rate limits, tests at unit, integration and end-to-end level.

## Stack

Next.js 16 (App Router, React 19) · TypeScript · Drizzle ORM on Postgres 17 · S3-compatible storage
(RustFS locally) · Better Auth · Vitest · Playwright · pnpm 12 · Node.js 24.

## Requirements

- Node.js 24 (`.node-version`)
- pnpm 12 (`corepack enable` picks the exact version from `package.json`)
- Docker (Postgres 17 and the S3-compatible image storage run in containers)

## Quickstart

```bash
pnpm install
cp .env.example .env   # local defaults, no secrets
pnpm db:up             # Postgres on 127.0.0.1:5445, image storage on 127.0.0.1:9445
pnpm db:migrate
pnpm seed              # demo data (safe to run again)
pnpm dev               # http://localhost:3000
```

To see the made-up reviews and weekly sales of the demo, set `DEMO_MODE=1` in `.env` and restart
`pnpm dev`. With `0` (the default, and the only value production accepts) they are hidden.

The same `DEMO_MODE=1` opens the demo login at `/entrar`: `dona@marketplace.test` (owner),
`lumi@marketplace.test` (seller) or `comprador@marketplace.test` (buyer), with the `DEMO_PASSWORD` of `.env`.
Discord and Google need their own keys: [docs/SETUP.md](docs/SETUP.md).

`http://localhost:3000/api/health` answers `{"ok":true,"db":true}` when everything is up.

## Commands

| Command                             | Does                                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `pnpm db:up` / `pnpm db:down`       | Start / stop Postgres (5445) and the image storage (9445, bucket created)                                      |
| `pnpm storage:setup`                | Create the local image bucket (part of db:up); pages load images via /imagens                                  |
| `pnpm db:generate`                  | Create a SQL migration in `src/db/migrations` from `src/db/schema`                                             |
| `pnpm db:migrate`                   | Apply pending migrations to `DATABASE_URL`                                                                     |
| `pnpm dev`                          | Development server with hot reload                                                                             |
| `pnpm build`                        | Production build into `.next/standalone` (static files, migrations and demo art copied)                        |
| `pnpm start`                        | Run the production build (`node .next/standalone/server.js`)                                                   |
| `pnpm lint` · `pnpm typecheck`      | ESLint (with the architecture rules) · route types + TypeScript                                                |
| `pnpm test` · `pnpm test:unit`      | Unit and integration tests (needs `pnpm db:up`) · unit tests only                                              |
| `pnpm e2e`                          | Build, boot on an empty database, seed it, Playwright tests at 375 and 1440 px, on an iPhone and on an Android |
| `pnpm check`                        | lint + typecheck + format check + tests                                                                        |
| `pnpm format` · `pnpm format:check` | Prettier: fix · check                                                                                          |
| `pnpm seed`                         | Demo data; safe to run again, refused in production                                                            |
| `pnpm tokens`                       | Regenerate `src/styles/tokens.css` from `design/tokens.json`                                                   |
| `pnpm demo:art`                     | Redraw the demo item art in `assets/demo/`                                                                     |

The first `pnpm e2e` needs the browsers once: `pnpm exec playwright install chromium webkit` (WebKit is the
engine of every browser of the iPhone).

## Environments

`APP_ENV` is `local`, `staging` or `production`. The Docker image is built once and runs on staging and
production; `SEED_ON_BOOT=1` fills a staging database with the demo data, and production refuses both the
seed and demo mode. Every variable is documented in [.env.example](.env.example) and validated in
`src/lib/env.ts`.

## Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): folders, import rules, how to add a feature, security
  checklist, glossary.
- [docs/SETUP.md](docs/SETUP.md): Discord and Google login keys, and the Discord notice of paid orders.
- [CLAUDE.md](CLAUDE.md): short rules for AI coding sessions.
