# CLAUDE.md

Rules for AI coding sessions in this repository. Details: [README.md](README.md),
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SETUP.md](docs/SETUP.md).

## Commands

- Setup: `pnpm install`, `cp .env.example .env`, `pnpm db:up` (Postgres + image storage),
  `pnpm db:migrate`, `pnpm seed` (demo data), `pnpm dev`.
- `DEMO_MODE=1` (local and staging, never production) shows the prototype's made-up weekly sales and the made-up
  reviews of the demo orders: the home ranking, the cards, and the item and kit pages. With `0` they are
  hidden, even with the demo data in the database. The weeks live in `src/features/demo/domain/demo-numbers.ts`
  and are read only by `src/features/catalog/server/numbers.ts`; the reviews, in `demo-reviews.ts`.
- Login: `getCurrentUser()` (`src/features/auth/server/session.ts`) says who is logged in; only
  `features/auth/server/` imports Better Auth. A link to the login is `loginHref(path)`. Discord and
  Google keys: [docs/SETUP.md](docs/SETUP.md); without keys a provider is not offered.
- Access: every route and server action calls `requireRole(user, rolesThat.…)` or a rule of
  `src/features/auth/domain/access.ts` before it reads or writes. A refusal is an `AccessError`; a
  page or action answers it with `.catch((error) => answerAccessError(error, path))`.
- Demo login, only with `DEMO_MODE=1`: `dona@marketplace.test` (owner), `lumi@marketplace.test` (seller) and
  `comprador@marketplace.test` (buyer), password `DEMO_PASSWORD` (`.env.example`), at `/entrar`. Run
  `pnpm seed` after changing it.
- Before every push: `pnpm check` (lint + typecheck + format check + unit and integration tests;
  needs `pnpm db:up`). End to end: `pnpm e2e` (boots on an empty database, then seeds it; a second
  server of the same build runs with `DEMO_MODE=1` for the login and purchase tests). It also runs on an
  iPhone (WebKit) and an Android: check every screen there too, with a field focused and the menu open.
- New table: one file in `src/db/schema/`, re-exported by its `index.ts`, then `pnpm db:generate`;
  never hand-edit generated SQL.
- Orders: `orders.status` is written only by `transitionOrder()`
  (`src/features/orders/server/transition.ts`). What must happen once (give the stock back, notify)
  happens only when it returned `true`. It takes a transaction, so stock and state change together. It
  also writes the step's line in the order's chat.
- Paid: only `payOrder()` (`src/features/orders/server/pay.ts`) moves an order to `paid`. After the commit it
  tells the seller on Discord once (`notifySeller()`, `features/notifications/server/`), without waiting.
  `DISCORD_WEBHOOK_PEDIDOS` is a secret and optional (docs/SETUP.md): never log it, and
  a test never calls the real Discord. The words and the link are in
  `features/notifications/domain/paid-notice.ts`; any text a person typed goes through `plainText()`.
  `fixNick()` tells her again (`notifyNickFixed()`) when the nick of a `paid` order changes.
- Order pages: `/pedido/<number>` (chat, "Confirmar que recebi") and `/minhas-compras`. A link to an
  order is `orderHref(number, status)`: while it waits for the Pix, or expired, its page is the Pix page.
- Chat: `messages` is inserted only by `appendMessage()` (`src/features/orders/server/messages.ts`),
  which locks the order, so `GET /api/orders/<number>/messages?after=<id>` never loses one. Messages are
  never edited or deleted, and each `POST` brings a `requestKey`: the same key is the same message. A route
  handler that writes checks `isSameOrigin(request)` (`src/lib/same-origin.ts`).
- Panel orders: reads only through `src/features/orders/server/panel.ts` (the seller gets her own, and never the
  buyer's e-mail), buttons in `server/panel-actions.ts`, which answer `'done'` or `'refused'`. An order `cancelled` or
  `paid_out_of_stock` without `refundedAt` is a Pix to give back by hand. `getMessages()` marks the chat as read for
  that person: never call it for a list.
- Panel (`/painel`, seller and owner): `docs/ARCHITECTURE.md`, "The panel". A new section is one line in
  `src/features/shell/domain/panel-sections.ts`, added with its screen; its CSS is a file of its own (`panel-*.css`) on
  top of `panel.css` and `panel-fields.css`. The toast, the question, one sending at a time, the search, "Mostrar mais…" and the icons are in
  `src/lib/ui/panel/`. "Loja" (`/painel/loja`, owner only) has a menu of its own: a page of it is a line of `storePages`. The layout guards nothing: each page checks the access. Who works in the store lands there after
  the login (`landingPath()`). A link to an order inside it is `panelOrderHref(number)`, never with `prefetch={true}`.
- Phone keyboard in the panel: `PhoneKeyboard` puts `is-typing` on `<html>`; a bar fixed at the bottom hides with it.
- Reviews: one per delivered order, written only by `src/features/reviews/server/reviews.ts`. Every rating and
  list comes from `getRatings()` / `getItemReviews()` (`server/queries.ts`), which leave out the hidden ones and,
  out of demo mode, those of demo orders. A buyer's name in public is `publicName()`
  (`domain/review.ts`), never the account's name as it is, never the e-mail.
- Buying: only `createOrder()` (`src/features/orders/server/create-order.ts`) inserts an order, and a
  sale changes `items.stock` only through `reserveStock` / `releaseStock`
  (`src/features/catalog/server/stock.ts`), given the order's `stockItemIds`. One order waiting for the
  Pix per account, and a pause after two Pix left to expire (`domain/unpaid.ts`). A routine inside the
  app, every 60 s (`server/routine.ts`), expires unpaid orders and delivers the ones shipped
  `settings.autoConfirmDays` days ago; `/api/health` says `routine: 'late'` when it stops. Dates of an order
  are the database's `now()`. Nobody can buy while `settings.terms_version`
  is empty; `pnpm seed` sets it to 1.
- Items and kits are written only by `src/features/catalog/server/edit-items.ts` (actions for the panel's
  screens: `panel-actions.ts`). A stock edit is never a plain value: the screen also sends the stock it was
  showing, and `stockAfter()` puts the difference on the stock of now. An item's `slug` never changes, and
  an item is hidden, never deleted. The shop's card without its link is `ItemCardFace` (the form's preview).
- People: a role, `users.deactivatedAt` and the seller profile of an account change only through
  `src/features/auth/server/people.ts`, which keeps at least one owner.
- The `settings` row: `saveStore()` (`src/features/settings/server/edit-settings.ts`) writes the store's data and
  `publishText()` (`src/features/legal/server/publish-text.ts`) the legal texts, with version and date. The
  owner's best sellers (`items.rankingPosition`): only `saveRanking()` (`src/features/catalog/server/ranking.ts`).
- Kept pages: the home, `/itens` by its filters, an item and a kit live in `src/app/(store)/` and are kept in the
  server's memory (`src/lib/store-cache.ts`; ARCHITECTURE, "Kept pages"). Every write of something they show
  calls `storeChanged()` after its commit. They read nothing of the visit (no `connection()` or `cookies()`, nor
  may the root layout and `src/app/not-found.tsx`); the header asks `/api/account`. Per-visitor pages go in `(site)/`.
- Images: only through `saveImage` / `imageUrl` (`src/features/media/server/images.ts`).
  Pages load them from this site (`/imagens/<id>/<size>.webp`), never from a storage URL.
- Photos of the order chat are private: only `sendPhoto()` (`src/features/orders/server/messages.ts`) stores one, and
  only `GET /api/orders/<number>/photos/<message id>/<thumb|full>` serves it, after `canSeeOrder`. Never give one
  to `saveImage` or `imageUrl`, and never make the bucket public (only `images/*` is).
- A route handler that receives a body reads it with `readBody(request, max)` (`src/lib/read-body.ts`). No
  `src/proxy.ts`: with one, Next.js keeps 10 MB of every body in memory (ARCHITECTURE, "Security baseline").
- Styles: global CSS in `src/styles/` with the prototype's class names (`index.css` for every page; a screen of
  some routes only is imported by their `page.tsx`, ARCHITECTURE "Styles and theme"); `tokens.css` is generated
  by `pnpm tokens` from `design/tokens.json` (never edit it by hand). Header,
  footer and theme button live in `src/features/shell/`; store values come from `getSettings()`. A `<Link>`
  to a section (`/#mais`) is `SamePageLink`: Next.js does nothing for the address already in the bar.
  Every `:hover` goes inside `@media (hover: hover)` (`src/styles/hover.test.ts`): a touch would leave it lit.
  Nothing endless or that scrolls may draw the screen again (`src/styles/light-scroll.test.ts`; ARCHITECTURE, "Light pages").
  One focus ring per control, in its own shape; a new field goes into `e2e/focus.spec.ts`. The widths between phone
  and desktop (cut header, text out of a card) are measured by `e2e/widths.spec.ts`.
- Staging: the same Docker image as production, with `APP_ENV=staging`. With `SEED_ON_BOOT=1` the server
  writes the demo seed on every start (refused in production), so stock and settings changed there go back to
  the seed's on the next deploy.
- Demo art: `assets/demo/*.webp`, drawn from SVG by `pnpm demo:art` (`scripts/demo-art.ts`). Never commit art of
  a real game or brand.
- Delivery time and hours: numbers in `settings` (`deliveryMinutes`, `opensAtHour`, `closesAtHour`). The
  sentences, "send by" and "late" come only from `src/features/settings/domain/store-hours.ts`.
  `materials.css` holds the two shared surfaces: `mt-night` (one per page, where the money is) and `mt-tray`
  (parchment under an item). A field's border is `--line-field`, which keeps 3:1; `--line` is only a divider.
- Legal pages: Markdown of `settings` (`termsText`, `refundText`, `privacyText`), drawn only through
  `parseLegalText()` (`src/features/legal/domain/legal-text.ts`), never as HTML. Paths and titles:
  `legalPages` (`domain/legal-pages.ts`).
- Demo data: the typed lists in `src/features/demo/domain/demo-data.ts`, written by `pnpm seed`
  (upserts, safe to run again, refused when `APP_ENV=production`). It also puts the four demo orders of
  `comprador@marketplace.test` back: state, dates, chat and no review. The reviews of the shop window bring 355
  delivered orders of made-up buyers, without a chat. Tests reuse the same lists.

## Language

English for code, files, tables, comments, docs and commit titles. Portuguese only for screen
text (the prototype's exact words) and page URLs. The Orbelia server is always `gameServer`,
never `server`.

## Import rules (ESLint enforces them)

1. `app/` imports `features/` and `lib/`; no business rule, no database.
2. Only server-only modules (`features/*/server/**`, `lib/rate-limit.ts`, `lib/health.ts`,
   `scripts/`) import `@/db`, and each starts with `import 'server-only'`.
3. `features/*/domain/**` is pure: only other `domain/` folders and `lib/`.
4. A feature uses another only through its `domain/` and `server/`, never its `components/`.
5. `lib/` imports from no feature.
6. Only `lib/env.ts` reads `process.env`.

The rules apply to the `@/` alias and to relative paths alike. `APP_ENV` (`local`, `staging` or
`production`) is required everywhere and has no default: the app does not start without it.

## Next.js

This is Next.js 16.4: read `node_modules/next/dist/docs/` before deciding a Next.js detail.
Use only stable options (no `experimental.*`).

## Tests

Test first. Unit `*.test.ts` and integration `*.int.test.ts` sit next to the file; integration
tests use the real Postgres, never SQLite or a mock. A test that makes calls meet at a lock uses `race()` or
`whileLocked()` (`src/test/race.ts`), never its own `pool.connect()`; tables are
emptied with `emptyTables()` (`src/test/empty-tables.ts`), never `TRUNCATE`. `pnpm test` may run in two worktrees at
once; `pnpm e2e` may not. The CI runs the e2e in two halves, one machine each:
a new project goes into one of them (`projects()` in `playwright.config.ts`).
