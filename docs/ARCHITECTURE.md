# Architecture

How the code is laid out, which imports are allowed, and how to add to it safely. The product rules
are summed up in the README.

## Folder map

```
src/
├─ app/                 ROUTES ONLY: thin pages, layouts and route handlers
│  ├─ api/health/       GET /api/health (Docker healthcheck, deploy check, routine of the orders)
│  ├─ api/auth/[...all]/  GET /api/auth/callback/discord|google; everything else there is 404
│  ├─ entrar/           the login page
│  ├─ imagens/[id]/[file]/  GET /imagens/<id>/<size>.webp: storage images, served by this site
│  ├─ api/account/      GET /api/account: who is logged in, for the header of a kept page
│  ├─ (store)/          the store's public pages, kept between visits ("Kept pages" below), in StoreFrame:
│  │  ├─ page.tsx       the home
│  │  ├─ itens/[categoria]/[qualidade]/[ordem]/  the catalog by its filters (the address
│  │  │                 stays `/itens?…`, next.config.ts turns it into this path)
│  │  └─ item/[slug]/, kit/[slug]/  an item and a kit
│  ├─ (site)/           the rest of the store, drawn on each visit, inside SiteFrame (its layout.tsx):
│  │  ├─ itens/         the catalog with a search (`?q=`) or a filter value that does not exist
│  │  ├─ comprar/[slug]/, pedido/[numero]/pix/  the checkout and the order's Pix page
│  │  └─ error.tsx      the error page
│  ├─ painel/           the panel of the seller and the owner, with its own header and bar
│  └─ not-found.tsx     the 404 page, inside the site's header and footer
├─ features/<feature>/  ONE FOLDER PER SUBJECT (created by the phase that needs it)
│  ├─ components/       React components (+ CSS Modules when needed)
│  ├─ domain/           pure rules and types: no database, no Next.js
│  └─ server/           server-only: queries.ts (reads), actions.ts (writes)
│  (today: catalog → items and kits: the home (server/home.ts), the catalog (server/catalog.ts)
│   and the item page (server/item-page.ts) queries, the address filters (domain/filters.ts), and
│   the card, catalog, item and kit components, and the only writes of the stock by a sale
│   (server/stock.ts);
│   game-servers → getCurrentGameServer() (null before `pnpm seed`);
│   home → the home's sections, category filter and FAQ;
│   media → saveImage / imageUrl / readImage (public), saveChatPhoto / readChatPhoto (private to an
│   order, called only by orders), storage.ts private;
│   demo → the prototype's demo data and seedDemo(), run by `pnpm seed`;
│   auth → the login: getCurrentUser() and requireRole() (server/session.ts), the access rules
│   (domain/access.ts), the login and logout actions, the return path (domain/return-path.ts) and
│   the login page;
│   orders → the order states and transitionOrder(), createOrder(), the routine that expires and
│   delivers (server/routine.ts), the chat (server/messages.ts, server/chat.ts, components/use-chat.ts),
│   the checkout, the order's Pix page, the order's page and "Minhas compras";
│   notifications → notifySeller() and notifyNickFixed(), the Discord messages of a paid order;
│   reviews → the review of a delivered order (server/reviews.ts), the ratings and lists of the items
│   (server/queries.ts), the name shown in public (domain/review.ts) and both screens;
│   settings → getSettings(); shell → site header, footer, theme button, theme script and the
│   body of the 404 and error pages)
├─ db/                  Drizzle client (client.ts), schema/ (one file per table), migrations/
├─ lib/                 SHARED AND SMALL: env, money, number, dates, rate-limit, same-origin, health, heartbeat, security-headers
│  └─ ui/               presentational pieces two features draw: price, slot, stock, quantity, steps, icons
│     └─ panel/         what every screen of the panel uses: toast, question, sending, icons, phone keyboard
├─ styles/              GLOBAL CSS: tokens.css (generated), then one file per prototype component
├─ test/                test helpers (vitest setup, throwaway database URLs)
├─ instrumentation.ts   server start hook → instrumentation-node.ts (boot checks, routines); onRequestError logs
e2e/                    Playwright tests
scripts/                migrate, seed, storage setup, design tokens, standalone assets, Docker smoke test
tests/                  repository-wide tests (architecture rules, design tokens)
```

Planned features: `game-servers`, `catalog`, `home`, `media`, `settings`, `auth`, `orders`, `payments`,
`chat`, `notifications`, `reviews`, `admin`.

## Import rules

ESLint enforces them (`eslint.config.mjs`) and `tests/architecture.test.ts` proves it. Inside a
feature, import siblings with relative paths; `@/features/<other>/…` is only for another feature.
The rules hold either way: a forbidden import written as a relative path
(`../../catalog/components/Card`) fails lint like its `@/` form.
No barrel `index.ts` files (they blur the server/client boundary); the one exception is
`src/db/schema/index.ts`, because Drizzle needs one schema object.

| #   | Rule                                                                                                                                                      | Allowed                                                                                            | Forbidden (lint error)                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1   | `app/` imports `features/` and `lib/`; no business rule, no database                                                                                      | `src/app/page.tsx`: `import { getItems } from '@/features/catalog/server/queries'`                 | `src/app/page.tsx`: `import { db } from '@/db/client'`                                              |
| 2   | Only server-only modules import `@/db`: `features/*/server/**`, `lib/rate-limit.ts`, `lib/health.ts`, `scripts/`. Each starts with `import 'server-only'` | `features/catalog/server/queries.ts`: `import { db } from '@/db/client'`                           | `features/catalog/components/Card.tsx`: `import { db } from '@/db/client'`                          |
| 3   | `features/*/domain/**` is pure: only other `domain/` folders and `lib/`                                                                                   | `features/orders/domain/x.ts`: `import … from '@/features/catalog/domain/filters'`                 | `features/catalog/domain/filters.ts`: `import { headers } from 'next/headers'`                      |
| 4   | A feature uses another feature only through its `domain/` and `server/`, never its `components/`                                                          | `features/orders/server/actions.ts`: `import … from '@/features/catalog/server/stock'`             | `features/orders/server/actions.ts`: `import { Card } from '@/features/catalog/components/Card'`    |
| 5   | `lib/` imports from no feature; it holds only what several features share                                                                                 | `lib/rate-limit.ts`: `import { db } from '@/db/client'`                                            | `lib/money.ts`: `import … from '@/features/catalog/domain/filters'`                                 |
| 6   | Only `lib/env.ts` reads `process.env`                                                                                                                     | `import { env } from '@/lib/env'` then `env.siteUrl`                                               | `features/catalog/domain/filters.ts`: `process.env.X`                                               |
| 7   | The image storage is private to `features/media`: everyone else calls `saveImage` / `imageUrl`                                                            | `features/catalog/server/actions.ts`: `import { saveImage } from '@/features/media/server/images'` | `features/catalog/server/actions.ts`: `import { putObject } from '@/features/media/server/storage'` |

Exemptions, on purpose: `src/test/**` may read and set `process.env` (it prepares the test
environment); `src/lib/**/*.int.test.ts` may import `@/db` to set up rows; `src/instrumentation.ts`
reads `process.env.NEXT_RUNTIME` (set by Next.js, not app configuration) with an inline
`eslint-disable` that says so. Config files at the repository root may read `process.env`.

## How a request flows

```
page (src/app) → feature server function (features/x/server) → access check → database (src/db)
```

The page only calls the function and renders the result. The server function checks who is
asking, validates the input, runs the query and returns only the columns the page needs.

## Login and session

Better Auth 1.7 with the Drizzle adapter (`src/features/auth/server/auth.ts`, the only file that
configures it). Only `features/auth/server/` imports it; everyone else calls `getCurrentUser()`.

```
"Entrar com Discord" → server action → Discord → GET /api/auth/callback/discord → back to ?voltar=
```

- **Start and end are server actions** (`server/actions.ts`), so they work without JavaScript. Over
  HTTP only the callback is open (`server/handler.ts`): Better Auth's own sign-up, update and session
  routes answer 404.
- **Account:** the existing `users` table, plus `accounts` (one row per Discord or Google login),
  `sessions` and `verifications` (a login on its way, with its `state`). `role` cannot come from the
  client or from the provider: a new account is always `buyer`.
- **Linking by e-mail** only when the e-mail is verified on both sides. A Discord or Google account
  without a verified e-mail becomes an account of its own, with a made-up `…@sem-email.invalid`
  address that cannot receive mail (`domain/profile.ts`): whoever sends notices must skip it.
- **Session:** a row in `sessions` for 30 days and an httpOnly, SameSite=Lax cookie (Secure outside
  local). Logging out deletes the row. The user, with the role, is read on every request.
- **Deactivated account** (`users.deactivatedAt`): `getCurrentUser()` answers null, and every login is refused
  where the session is created, whatever the provider. The login page says "Essa conta foi desativada pela
  loja." (`?erro=desativada`, or `?error=` from Better Auth: `loginErrorOf`).
- **Not stored:** provider tokens, IP address and browser of the session.
- **Return path:** always through `safeReturnPath()` and `loginHref()` (`domain/return-path.ts`),
  which accept only paths of this site.
- **Demo login:** e-mail and password of the three seed accounts, only with `DEMO_MODE=1`. With `0`
  the form is not rendered and the action and the library refuse it. `pnpm seed` stores the hash of
  `DEMO_PASSWORD` (`features/demo/server/demo-passwords.ts`); nobody can sign up with a password.
- **Keys:** `docs/LOGIN-SETUP.md`. A provider without keys is not offered; production needs both.

## Roles and access

The matrix "Quem vê o quê" of the product spec is code: pure functions in `src/features/auth/domain/access.ts`,
tested line by line in `server/access-matrix.test.ts`. Two kinds of check, both before any read or
write:

- **By role, no record yet:** `requireRole(await getCurrentUser(), rolesThat.usePanel)`. It returns
  the person or throws an `AccessError`: 401 without a login, 403 with another role.
- **By record:** `canSeeOrder`, `canEditItem`, `canMarkShipped`… with the few fields they ask for
  (`buyerId`; `sellerUserId`, which is `sellers.userId`; `status`). When one says no, the server
  function throws `new AccessError(user ? 403 : 401)`.

A refusal never reaches the screen as an error. Next.js's `unauthorized()` and `forbidden()` are
still experimental, so only `redirect` and `notFound` are used:

| Who answers         | 401 (no login)                                             | 403 (this account may not)                                 |
| ------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| Page, server action | goes to the login and comes back to the page (`loginHref`) | the 404 page, the same as for a record that does not exist |
| Route handler       | `new Response(null, { status: error.status })`             | the same: the plan asks the chat API for a 403             |

Pages and actions get both with `.catch((error) => answerAccessError(error, '/minhas-compras'))` on
the server function's promise; any other error goes on to the error page. An action that forgets it
still refuses: the error is thrown before the write.

- **The seller is matched by account and role:** an account that goes back to `buyer` loses the items
  and orders at once, even if `sellers.userId` still points to it.
- **The buyer's e-mail** is selected only after `canSeeBuyerEmail(user)`.

### People

`getPeople`, `changeRole` and `setDeactivated` (`features/auth/server/people.ts`), for the owner only. The
buttons call `people-actions.ts`.

- **There is always an owner:** nobody changes the own role or account, so whoever asks stays one. The rows of
  the owners, of who asks and of the person are locked in id order, and who asks must still be an active owner:
  two owners who take each other out at the same time leave one.
- **The seller profile follows the account:** who becomes a seller gets a `sellers` row; who goes back to buyer
  or is deactivated has it stopped (`active = false`), and it comes back with the role or the account. An owner
  keeps the profile from when they sold.
- **Nothing is deleted:** the items of who stopped stay in the shop and the orders go on, with the owner.
- **Deactivating** ends that person's sessions. Reactivating gives the account back with the role it had.
- **The first owner** of an empty production database has no way in yet: every new account is a buyer.

## Orders

Table `orders` (`src/db/schema/orders.ts`), states and arrows in
`src/features/orders/domain/order-status.ts`, moves in `server/transition.ts`.

- **One way to change state:** `transitionOrder(id, from, to, extra?, tx?, stepText?)` is one
  `UPDATE … WHERE id = … AND status = from`, plus the step's line in the chat. Two calls at the same time never both get `true`: the
  second waits for the row and no longer finds it in `from`. `false` means nothing was written: no
  such arrow, too late, or no such order.
- **Copies:** name, price, image and game server of the item, so an old order never changes.
  `stockItemIds` lists the items whose stock the order takes (the item, or the kit's pieces on that
  day); giving stock back reads this list, never `kit_pieces`.
- **The database refuses** a total that is not price × quantity, a state without its dates (or dates
  ahead of the state), a paid order without its payment, a nick with spaces around it, and the same
  provider payment on two orders.
- **`number`** (from 1001) is the one people see; `id` stays inside the code. An insert that fails
  leaves a gap in the numbers.
- **The payment provider** is only `provider` and `providerPaymentId`; `qrCode` and `copyPasteCode`
  exist in any Pix.

### Creating an order

`createOrder()` (`server/create-order.ts`) is the only insert, called by the action of the checkout
(`placeOrder`). The browser says which item, how many and for which character; price, name, seller,
stock and total are read from the database. In one transaction:

1. **Lock the buyer's `users` row.** One purchase per buyer at a time: a double click waits here.
2. **Look for the same purchase:** the page makes a new `checkoutKey` each time it is drawn. Same key
   with the same item, quantity and nick is the same order, so a resent form or a lost answer gets
   the order that already exists. The unique index `orders_checkout_unique` guards it too.
3. **Count the unpaid orders:** at most `MAX_UNPAID_ORDERS` (1) per account, or one
   account could hold the whole shop without paying. One past its time counts no more, even before the
   routine expires it.
4. **The pause** (`domain/unpaid.ts`): two Pix left to expire in the last 24 hours, counting
   the ones past their time that the routine has not seen yet, stop new orders until the older of them is
   24 hours old (`tooManyExpired`, with `until`). The buyer cannot cancel an order waiting for the Pix, so
   the pause cannot be dodged. Not the demo buyer in demo mode: until the Pix exists nobody can pay one
   there, and every test purchase expires. There is no cap on quantity or value per order.
5. **Take the stock** with `reserveStock(tx, stockItemIds, quantity)`
   (`features/catalog/server/stock.ts`): every item in the list or none, never below zero. For a kit
   the list is its pieces.
6. **Insert the order** with that list in `stockItemIds`, and keep the nick in `last_nicks`, which
   fills in the next purchase on the same game server.

A refusal (`soldOut`, `notEnough`, `belowMinimum`, `tooManyExpired`…) is a value, not an error, and writes nothing.
Without `settings.termsVersion` nobody can buy: the order has to say which terms were accepted.

**Lock order**, for any new code that touches these rows: the buyer, then the order, then the items in
id order (`reserveStock` and `releaseStock` already do the last part).

### The payment and the notice

`payOrder(id, payment)` (`server/pay.ts`) is the only place that moves an order to `paid`. When `transitionOrder`
answers `true`, so once per order and after the commit, it calls `notifySeller(order)`
(`features/notifications/server/notify-seller.ts`), which posts a message in the seller's Discord channel
(a product decision). A late payment (`expired` → `paid`) has to go through this file too.

- **Discord never matters to the order:** the payment does not wait for the request, which gives up after 5 s and
  never throws. There is one try; a failure leaves one line in the log with the order's number.
- **The address is the secret** (`DISCORD_WEBHOOK_PEDIDOS`, [DISCORD-NOTICE-SETUP.md](DISCORD-NOTICE-SETUP.md)):
  the log has the status or the kind of error, never the error's message. Without it nothing is sent.
- **The message** (`domain/paid-notice.ts`) has the number, the item, the quantity, the nick and the link, never
  the e-mail. The nick is typed by a stranger: `plainText()` takes every symbol's meaning away, and
  `allowed_mentions` is empty, so nobody is pinged. The item's picture goes only when the site is https:
  Discord fetches it from `/imagens/…` itself.
- **A second message** (`domain/nick-fixed-notice.ts`): when `fixNick` changes the nick of an order that is
  already `paid`, it calls `notifyNickFixed` after the commit, in the same way. Before the payment it does not: the
  first message has the right nick. Both end with the same link, `orderLink()` of `paid-notice.ts`.

### Chat

Table `messages`, rules in `domain/messages.ts`, reads and writes in `server/messages.ts`, answers of
`GET` and `POST /api/orders/<number>/messages` and of the photos in `server/chat.ts`. The page asks every few seconds for
what came after the last message it has; there is no open connection.

- **The cursor is the message's id, not its time.** Two messages can have the same time, and a
  transaction that began first can end last. An id alone is not enough either: ids are handed out
  before the commit. So `appendMessage(tx, orderId, …)`, the only insert, locks the order's row first
  and keeps it until the transaction ends. The messages of one order are written one at a time, their
  ids grow in the order in which they become visible, and "everything after id N" neither skips nor
  repeats one. Only `GET` moves the cursor: the answer of a `POST` may come with an id above a message
  the page has not seen yet.
- **Steps of the order:** `transitionOrder` writes the step's line (`stepTexts`, author `system`) in the
  same transaction and only when it moved the order, so each step appears once. Two
  more lines of the system are not steps: a corrected nick and a Pix given back (`server/manage.ts`).
- **Who writes:** the order's buyer, its seller and the owner (`canSeeOrder`); anybody else gets a 403.
  The message keeps as whom it was written (`authorOf`), never the person's e-mail or id in the answer.
- **Text:** 1 to 1,000 characters, trimmed, stored and shown as plain text. 20 messages per minute per
  person, over all orders.
- **Sending twice is one message:** the browser makes up a `requestKey` for each message. `sendMessage`
  locks the order, looks for that key of that person in that order, and only then counts the message
  against the limit and writes it, so a retry answers the first message even when both arrive together.
- **Append-only:** nobody edits or deletes: the conversation is the evidence in a dispute.
- **Other sites:** the `POST` accepts only JSON from a page of this site (`src/lib/same-origin.ts`). Next.js
  checks that for server actions, not for route handlers.
- **Size:** the bytes of a body are counted while they arrive (`readBody`, `src/lib/read-body.ts`), so one
  without a `content-length` is refused all the same. There is no proxy (`src/proxy.ts`, "Security baseline"):
  with one, Next.js keeps 10 MB of each body in memory and waits for the rest before the route runs.

### Photos in the chat

One photo per message, with or without text: `messages.photo_key`, `photo_width` and
`photo_height`. Rules in `features/media/domain/chat-photos.ts`, files in `features/media/server/chat-photos.ts`.

- **Private to the order:** `GET /api/orders/<number>/photos/<message id>/<thumb or full>` checks `canSeeOrder` on
  every request: 401, 403, or 404 when that message of that order has no photo. The answer is `private,
no-cache` with an `ETag`: the browser keeps it but asks again each time, and nothing in between stores it.
- **Never by `/imagens`:** the files are under `chat/` and the public route only builds paths under `images/`.
  The key stays in the server; the browser gets the address above. The bucket must not be public: `ensureBucket`
  opens only `images/*`.
- **What is stored** is never the file that came: JPEG, PNG or WebP by its first bytes, up to 12 MB and 50
  megapixels, becomes two WebPs without EXIF or GPS. They are limited by pixels and not by the longest side (6.5
  and 0.4 megapixels), so a long screenshot stays readable. One is opened at a time, for the memory.
- **Sending:** `POST /api/orders/<number>/photos`, a form with `photo` and `text`, and the message's `requestKey` in
  the `Idempotency-Key` header, so access, a repeated key and the limit (20 photos in 10 minutes per person,
  also the refused ones) are answered before the photo is received.
- **One message, one photo:** the files are written before the order is locked. Of two sendings with the same
  key, the second finds the first one's message and deletes its own files; a message's files are never
  written again. When the message cannot be written, the files go, unless the database cannot say whether they are in use.
  Only a server that stops in the middle leaves files without a message.

### The open chat

`useChat` (`components/use-chat.ts`) keeps the page of an order up to date: it asks 4 s after the last
answer, only while the page is visible, and at once when the person comes back to it.

- **What is on the screen** (`chatDays`, `domain/chat-view.ts`) is what the server drew, what the `GET`s
  brought and the outbox, each message once: by id, and by `requestKey` while it has none. Only the first
  two say where the next question starts.
- **The outbox** (`components/outbox.ts`) has what this tab sent, one at a time and in order. A message that
  did not go stays with "Tentar de novo" (same key) and "Descartar". It lives outside the page and in
  `sessionStorage`, so leaving, reloading or logging in again does not lose it. The file of a photo is in
  IndexedDB (`components/photo-store.ts`) until it is sent or given up, for a day at most.
- **A photo** is chosen or pasted in `use-photo-draft.ts` and drawn by `ChatPhoto.tsx`. Its room comes from the stored
  size, so nothing moves when it loads. The conversation loads `thumb`; `full` only when it is opened.
- **Scrolling** (`use-chat-scroll.ts`): whoever is at the end follows the conversation, whoever scrolled up
  stays there, and the form goes above the phone's keyboard.
- **The page follows the order:** a line of the system in a `GET` draws the page again
  (`router.refresh()`), so the state, the steps and the buttons change on both sides without a reload.
  `getOrderPage` reads the chat before the order: a step that lands between the two reads comes in the
  next `GET`, and draws the page again.
- **Hours of the store**: outside `settings.opensAtHour` to `closesAtHour` (São Paulo time,
  every day) the buyer sees `offHoursNotice(settings)` above the field. Messages go all the same.

### The panel's orders

Reads in `server/panel.ts`, what the buttons do in `server/manage.ts`, the server actions in
`server/panel-actions.ts`. The screens are in `components/panel/` (see "The panel").

- **Who sees what:** `getPanelCounts`, `getPanelOrders` and `getPanelOrder` start with
  `requireRole(user, rolesThat.usePanel)` and filter in SQL (`ordersOf`): the seller gets the orders whose
  `sellers.userId` is hers, without the `paid_out_of_stock` ones; the owner gets all. What only the owner sees is in
  `PanelOrder.support`, null for the seller, whose query does not even read the e-mail.
- **Lists:** `to_send` (by `paidAt`, which is also the first deadline), `sent`, `refund_due` (owner only) and `all`
  (every order that was paid, 50 at a time, with a search by nick or number).
- **Buttons:** each one locks the order's row, checks who is asking, and only then looks at the state. It answers
  `done` (also to the second click) or `refused` when the order is elsewhere, and draws the page again either way.
  `cancelPaidOrder` brings the state the owner saw: an order shipped in the meantime is not cancelled as if it was
  still here.
- **Stock of a cancelled order** goes back only from `paid`. A shipped item is with the buyer, and an order paid
  without stock never took any.
- **Refunds are made by hand** for now. An order that is `paid_out_of_stock`, or `cancelled`, without
  `refundedAt` is a refund still to make. "Já devolvi" writes `refundedAt` and `refundedBy`, once, and "Pix devolvido"
  in the chat; from `paid_out_of_stock` it also cancels the order.
- **Nick**: `correctNick`, owner only, while the order is `awaiting_payment` or `paid`, typed twice with
  the checkout's rules (`checkNicks`). The chat keeps the old and the new one, and `last_nicks` follows when it still
  had the wrong one. The seller of a `paid` order is told again ("The payment and the notice").
- **"Mensagem nova"** is per person: `order_reads` has the last message each person had on the screen. `getMessages`
  writes it, so it happens when the chat is opened and when the open chat brings something; a list never does. It is new
  when somebody else wrote after that; the steps of the order do not count. Next.js does not prefetch a dynamic
  page, so a link to an order marks nothing: keep `/pedido/<number>` without `prefetch={true}`.

### The routine

`startOrderRoutine()` (`server/routine.ts`) runs when the server starts and again every 60 s: it expires the
unpaid orders and delivers the shipped ones. Once an hour (and on the first run) it also deletes the rate
limit counters that ended a day ago (`pruneRateLimits`) and the expired sessions and pending logins
(`pruneExpiredLogins`, `features/auth/server/prune.ts`). A failing job is logged and the others still run.

**Is it alive**: each finished run is written in `src/lib/heartbeat.ts` (on
`globalThis`: instrumentation and the route handlers are bundled apart). A run still going after 5 minutes
logs `[orders] the routine has been running for 5 minutes` once. `/api/health` answers
`{ ok, db, routine: 'ok' | 'late' | 'off', routineRanAt }`: `late` after 5 minutes without a finished run.
The status is 503 only when the database does not answer, since the Docker HEALTHCHECK restarts the
container on it; a late routine answers 200 with `ok: false`, because a restart does not fix a stuck query and
would repeat. An uptime monitor looks for `"ok":true`. Every server error of a page, route or action also
leaves one `[request] …` line (`onRequestError`, `src/lib/request-error.ts`), without query string or headers.

**Delivery**: `delivered` comes from the buyer's "Confirmar que recebi" (`deliverOrder`) or,
`settings.autoConfirmDays` days after the shipping, from `deliverShippedOrders()`. Both go through
`transitionOrder`, so an order is delivered once and its chat has one line. The line of the routine says it
was automatic.

**One clock:** the dates of an order (`expiresAt`, the terms accepted, each step's `paidAt`, `shippedAt`,
`deliveredAt` unless the payment brings its own) are the database's `now()`, never the app's clock. The
limit of unpaid orders counts only those still inside `expiresAt`, so one past its time frees the place
before the routine expires it.

**Expiry:** `expireOrders()` takes each
unpaid order past `expiresAt` (by the database's clock) and, in a transaction of its own, moves it to
`expired` and gives back `stockItemIds`. The stock goes back only after `transitionOrder` answers
`true`, so several copies of the app, or a payment at the same moment, never give it back twice. One
order that fails is logged and tried again the next minute. The Pix page says the time is over on the
second, without waiting for the routine.

### Delivery time and hours

`src/features/settings/domain/store-hours.ts` has everything that comes from `settings.deliveryMinutes`,
`opensAtHour` and `closesAtHour`. No sentence about time is stored: change a number and every page says it.

- **Sentences:** `deliveryTimeText`, `businessHoursText` and `offHoursNotice`. With 30, 9 and 23 they are the
  exact words of a product decision.
- **`sendBy(paidAt, settings)`**, until when a paid order has to be sent, counts only the minutes in which the
  store is open: the store promises 30 minutes within the hours and nothing for the night. Paid at
  14:02: 14:32. Paid at 3:10 or at 23:45: 9:30. Paid at 22:50: ten minutes tonight and twenty in the morning,
  9:20. So it is never outside the hours, and the order in which they were paid is the order to send them.
- **`isLate`** is true after that time. Neither is stored: a new number also counts for the orders already paid.

## The panel

Everything under `/painel`, for the seller and the owner, drawn in `the panel prototype` (classes `pn-*`). One
panel: the owner has more sections and more buttons.

- **Access:** `app/painel/layout.tsx` is not a guard. Each page calls `requireRole` through its read and answers with
  `answerAccessError`: a visitor goes to the login and comes back, a buyer gets the 404.
  Its title comes from `titleFor(roles, title)`, so the tab of a 404 does not name the page.
- **The menu** is `features/shell/domain/panel-sections.ts`: one line per section, with its address, icon and roles.
  A section enters with its screen, so there is never a dead link. The same list draws the links of the header and the
  bar of the phone (`PanelHeader.tsx`), and `ToSend.tsx` is the number on "Pedidos" and on the site's "Painel".
- **The way in:** a seller or an owner who logs in without a return path lands on `/painel`
  (`landingPath()`, `features/auth/domain/return-path.ts`); a buyer, on the home. The site's header has "Painel" for
  both, and "Minhas compras" only for who buys: not the seller.
- **Shared pieces** (`src/lib/ui/panel/`): `useToast()` says what was done, with "Desfazer" when there is one,
  and `useToastPlace()` tells it what it must not cover;
  `PanelDialog` is a question in a modal, drawn in `.pn` so that no box around it styles it, with the first focus on
  `data-first`; `useSend()` runs an action once (or several together, with `together`), and `SendProblem` says when it did not get there, beside the button. Where there is no room beside it, `lost` says it in the message (`OFFLINE`); `KeepFresh` asks for
  the page again every minute and when the person comes back to the tab; `PhoneKeyboard` puts `is-typing` on `<html>`,
  with the size of what is left of the screen, while the keyboard of the phone is open.
- **Styles:** `panel.css` (base), `panel-fields.css` (forms), `panel-save.css` (the paper of a form and
  the bar that saves) and one file per section (`panel-orders.css`, `panel-items.css`,
  `panel-store.css`). A new
  section brings its own file, at the end of `panel-index.css`, which only the layout of `/painel` imports: who buys
  does not download the panel's CSS.
- **"Para enviar"** is a pile of letters with one open. What is on the screen comes from the server each time; the pile
  only keeps which one is open, and which one is leaving, so that it is seen to go.
- **"Todos"** grows in place: the address has `paginas`, and the page reads them all again, so going back to it or a new
  order never leaves a hole. The search is also in the address (`busca`).
- **Searches and lists:** `PanelSearch` writes what is typed in the address (`busca`) and the server answers;
  `MoreLink` asks for one more page and puts the focus on the first line it brought.
- **Order links** are `panelOrderHref(number)` in the panel and `orderHref()` on the site. Never `prefetch={true}`:
  it would mark the chat as read.

## Items and kits in the panel

Reads in `features/catalog/server/panel-items.ts`, writes in `edit-items.ts`, the server actions the screens
call in `panel-actions.ts`, rules and words in `domain/item-form.ts` and `domain/panel-items.ts`. The screens
are in `components/panel/`, with their styles in `panel-items.css`.

- **The bag** (`/painel/itens`, `ItemsPanel.tsx`) has the whole list; tabs and search run in the browser. Its order
  (`bagOrder`: what ran out, what is about to, the hidden ones last) is taken when the page opens or the tab changes,
  so an item never jumps from under the finger that is changing its stock. It is one stop of Tab, and the arrows walk
  in it. The parchment is beside it from 900 px on, and a sheet below that.
- **A change in the parchment is saved at once** (`use-item-edits.ts`): it shows before the server answers
  (`useOptimistic`). Clicks on the stock do not queue: while one is on its way, only the wanted number changes. Clicks
  up to 8 s apart are one change, with one "Desfazer".
- **The forms** (`ItemForm.tsx`, `KitForm.tsx`) run the server's own rules (`checkItemForm`, `checkKitForm`) before
  sending. A sentence shows on "Salvar" and leaves when its field is right (`use-form-errors.ts`). The shop window
  draws the real card of the shop (`ItemCardFace`), between two others that are on sale (`getShelf`).
- **The name in a square** keeps its end, which is often all that tells two items apart (`nameEnds`): "Cristais, pacote /
  com 1.000".

- **Whose items:** a seller reads and writes the own ones, the owner everyone's (`canEditItem`), always inside
  `getCurrentGameServer()`. Someone else's item answers like one that does not exist. A new item is of the
  person's own seller profile; the owner chooses the seller. The seller never changes afterwards.
- **Address:** made of the name when the item is added (`itemSlug`), with `-2`, `-3`… when the game server
  already has it. A new name never changes it, so shared links go on working.
- **Stock is a difference, never a value:** the screen sends the stock it was showing (`seen`) and the one the
  person wants. `stockAfter()` puts the difference on top of the stock of now, with the row locked, so what was
  sold or given back in between stays. Wanting 0 is having none to sell, whatever the stock is now. The answer
  says the real `before` and `after`; undoing is the same call with `seen: after` and `wanted: before`. The
  item form does the same with its hidden `estoqueVisto`.
- **Price and "Na loja"** are plain values: the last one wins. An order keeps its own copy of name, price and
  photo, so nothing here changes it, and the photos of old orders stay in the storage.
- **Nothing is deleted:** an item is hidden (`active`).
- **Kits** have 2 or 3 pieces, at most one per place (Roupa, Chapéu, Arma), all items of one seller in the same
  game server; the kit is sold by that seller. An edit replaces the pieces in one transaction, and waits for the
  sales that already read the kit (`key share` in `createOrder`), so no order has the price of one version and
  the pieces of the other. A hidden piece is
  still sold inside its kits (`inKits` tells the edit page which); a sold-out piece sells the kit out. An order
  already made gives stock back by its own `stockItemIds`, so it does not care about new pieces.
- **Photo:** `POST /api/items/photos` with the file itself as the body (`server/item-photo.ts`), apart from the
  form, because a server action takes 1 MB at most. It answers the key that the form sends in `foto`. JPEG, PNG or
  WebP, up to 12 MB and 50 megapixels, 60 in 10 minutes per person. A photo chosen and never saved stays in the
  storage, unused.
- **The shop changes at once:** every page reads the database at each visit, so an action only calls
  `refresh()` for the panel's own page.

## Store data and best sellers

For the owner only. The screens are in "The store's screens".

- **Store data:** `saveStore` (`features/settings/server/edit-settings.ts`, action `submitStore`) writes the whole
  form "Dados da loja", with the rules and words of `domain/store-form.ts`, and never the legal texts of the same
  row. The links go only to WhatsApp and Discord. A CNPJ has its check digits checked, also the ones with letters.
- **What an order already made follows:** its price, minimum and Pix time are of when it was made. The delivery
  time and the days until it confirms itself are read now, so a change counts for it too.
- **Best sellers**: `saveRanking(user, itemIds)` (`features/catalog/server/ranking.ts`, action
  `updateRanking`) replaces the whole list, up to 8 items of the game server, in one transaction with the game
  server's row locked. One call adds, removes or moves, and its `before` undoes it. An item hidden or sold out
  keeps its place in the list, and the home closes the gap.

### The store's screens

`/painel/loja` and its three pages, for the owner. The menu beside them is `StoreNav`, from `storePages`
(`features/shell/domain/panel-sections.ts`). Each page checks the access by itself.

- **"Dados da loja"** (`settings/components/panel/StoreDataForm.tsx`): the sentence of the delivery time is the one of
  `deliveryTimeText()`, cut by `deliveryTimePieces()` where its numbers are typed. `checkStoreForm()` runs in the
  browser on "Salvar" and again on the server. The first wrong field takes the focus, and each sentence goes as soon as
  its field is right. The dark part at the end is what the foot of every page will say (`legalParts()`).
- **"Textos"** (`legal/components/panel/TextsEditor.tsx`): a draft for each text, kept only while the screen is open. The
  version it sends is the one it opened with, so a text somebody else published meanwhile is refused, not lost. The
  buttons go through `formatText()` (`domain/write.ts`) and `insertText`, so Ctrl+Z takes them back. A link of the
  preview opens in another tab.
- **"Mais vendidos"** (`catalog/components/panel/RankingEditor.tsx`): the list changes at once and is saved whole, one
  save after the other, always the newest list. Without a connection it goes back to what is stored,
  and the message says so in place of "saiu da lista".
- **"Pessoas"** (`auth/components/panel/PeopleList.tsx`): the team as badges, the buyers in a list that grows 50 at a
  time (`paginas`). A role changes at once, with "Desfazer", and the focus follows the person to the other list. An
  account is deactivated only after a question that opens on "Cancelar".

## Reviews

Table `reviews` (`src/db/schema/reviews.ts`): one per order (unique), 1 to 5 stars, a comment of up to 500
characters or none, and `visible`. `features/reviews/server/reviews.ts` is the only place that writes it,
besides the demo seed.

- **Who writes:** the buyer of a `delivered` order (`canReviewOrder`). An order that is not theirs, not
  delivered or not there answers the same 403.
- **Writing:** `POST /api/orders/<number>/review` with `{ stars, comment }`. The unique order decides between two at
  the same time: the second gets 409 and the review that is there. The form takes a 409 with its own words as
  sent (the first answer was lost); with other words, it offers to change the stored one. `PUT` changes it, and it
  keeps its date. 15 writes in 10 minutes per person.
- **Hiding:** `setReviewVisible(user, number, visible)`, only for the owner, takes the review off the item's page,
  the count and the average. Its buyer still sees it, and is told it is hidden. Changing it does not show
  it again. The button is `components/ReviewSwitch.tsx`, in the order's "Só a dona vê".
- **Reading:** `getRatings(itemIds)` gives the average and the count of cards, ranking and pages;
  `getItemReviews(itemId)` lists the newest 100, and the page opens with 3. The review of a kit is the kit's, not
  its pieces'.
- **The name in public** is `publicName()`: the Discord name; for an account with Google, which gives the real name,
  the first name and an initial ("Maria S."); "Comprador" when the name is empty or looks like an e-mail.
- **Across features:** the page of the order and the pages of the item and kit get the review as a node
  from `src/app/`, because a feature never imports another one's components.

## Legal texts

`/termos`, `/reembolso` and `/privacidade` show `termsText`, `refundText` and `privacyText` of the
`settings` row, so a change in the database is on the page at the next visit. The text is Markdown the
owner types; `parseLegalText()` (`src/features/legal/domain/legal-text.ts`) turns it into the few pieces
`components/LegalText.tsx` draws, and nothing else reaches the page:

- each `#` or `##` heading is a section: its number, its anchor and its line in "Nesta página" come from
  it. `###` stays inside the section;
- a quote (`>`) that opens the text is the notice above it; a line that is only `` `code` `` is the dashed
  tag ("Texto provisório"). Deleting them from the text takes them off the page;
- typed HTML shows as the characters typed, never as markup. A link keeps its address only when it is
  http(s), an e-mail, or a page of this site; otherwise only its words stay;
- an empty text shows "Este texto ainda não foi publicado.".

`marked` (no dependencies of its own) only reads the Markdown; its HTML output is never used. The date on
the page is `…UpdatedAt`. The demo texts are in `src/features/demo/domain/demo-legal-texts.ts`.

`publishText` (`features/legal/server/publish-text.ts`, action `submitText`) is the only writer, for the owner:
it sets the date and raises `…Version`, which for the terms is what an order records as accepted. So new terms
ask who is in the checkout to accept them again. The same text is no new version. The screen sends the version it
was opened with, and a text someone else changed meanwhile is never written over. Only the text of now is kept:
an order says which version was accepted, and the words of an older version are not stored.

## How to add a feature

1. Create `src/features/<feature>/` with the folders you need: `components/`, `domain/`,
   `server/`. Name it in English, after the subject (`orders`, not `pedidos`).
2. Put pure rules and types in `domain/` (for example `order-status.ts`). No database, no
   `next/*`. Unit test next to the file: `order-status.test.ts`.
3. Put reads in `server/queries.ts` and writes in `server/actions.ts`. Both start with
   `import 'server-only'`. Integration test next to the file: `queries.int.test.ts` (runs
   against the real Postgres, never a mock).
4. New table? Add `src/db/schema/<table>.ts`, re-export it from `src/db/schema/index.ts`, run
   `pnpm db:generate`, commit the generated SQL as is.
5. Put React components in `components/`. They receive data as props from the page; they never
   import `@/db` or another feature's `components/`.
6. Add the route in `src/app/` (Portuguese URL segment, for example `src/app/(store)/itens/`).
   The page calls the `server/` function and renders the components.
7. Run `pnpm check`. If you got a boundary wrong, `no-restricted-imports` names the rule and
   where the code belongs; a missing `import 'server-only'` fails `tests/architecture.test.ts`.

## Styles and theme

- **Tokens:** `src/styles/tokens.css` is generated by `pnpm tokens` (`scripts/build-tokens.ts`)
  from `design/tokens.json`: light values on `:root`, dark overrides on
  `[data-theme='dark']`. Never edit it by hand; `tests/design-tokens.test.ts` fails when it drifts
  from the JSON. Use the tokens (`var(--ink)`), not hex values, in new CSS.
- **Focus:** the rings in `base.css` are defaults with no weight (`:where()`), so a component's rule always wins. One ring
  per control, in the shape of what is seen: a field in a pill has `outline: none` and the pill draws the ring with
  `:has(input:focus-visible)`. `e2e/focus.spec.ts` counts the rings of every field.
- **Classes:** the prototype's own class names, split by component in `src/styles/` (`base`,
  `motion`, `buttons`, `item`, `ranking`, `kit`, `showcase`, `home`, `item-page`, `kit-page`,
  `catalog`, `flow`, `materials`, `shell`) and imported once through `src/styles/index.css` by the root layout.
  A screen that only some routes draw comes with its route: `login`, `checkout`,
  `orders`, `reviews` and `legal` are imported by each `page.tsx` that draws them, in that order, on top of
  index.css (`src/styles/route-styles.test.ts` checks both), so the home does not wait for the order's chat
  (first paint of the home: 119.9 KB, 24.9 KB compressed, down from 168.7 KB and 33.9 KB). What those
  screens share with every page (the page frame and `fl-card`, which the 404 draws) is `flow.css`. They come
  after `materials.css` and `shell.css`, so none of them may give an element a property those two give it. The
  panel imports the five and then its own (`panel*`, through `panel-index.css`) in its layout. A rule can be
  found in the artboard by its name.
  Page-only rules of an artboard go with the task that builds that page.
- **Materials of the inner pages:** `materials.css` has the store's two materials as classes.
  `mt-night` is the sky of the home, one per page, where the money is (the checkout's payment, the
  amount on the Pix page). `mt-tray` is the parchment of the item cards: the item of an order summary
  always rests on it (`PurchaseItem`). Both look the same in the two themes and bring their own text
  colours. `src/lib/ui/SkyShot.tsx` draws the dotted shot of the mark for an empty sky.
- **Contrast:** text has 4.5:1 and the border of what people fill in (`--line-field`) 3:1, in both themes,
  on the peach top of the page too. `--line*` are for separating, never for a field.
- **Light pages:** a page that is still, or only scrolls, barely uses the graphics card. `light-scroll.test.ts` reads the
  CSS and guards it. Nothing that scrolls has `backdrop-filter`. An endless animation moves only `transform`, `opacity`
  or `offset-distance`; a dot pulses by a disc that grows behind it, not by a shadow. What moves slowly moves in steps
  (`steps()`, or `--ease-12` of `motion.css`): the screen rests between them. The hero of the home and the kit stop when
  they leave the screen (`PauseOffScreen`, `KitStage`). `:hover` waits for the page to stop scrolling: write it as always,
  `postcss-still-hover.mjs` adds the condition in the build, with the mark of `scrollBootScript` on `<html>`.
- **Pictures** wait until they are near the screen (`Slot`); the one that opens a page is `first`.
- **Font:** Plus Jakarta Sans through `next/font/google`, downloaded at build time and served from
  this site; `--font-sans` names its CSS variable first.
- **Theme:** the site opens light (`data-theme="light"` on `<html>`). The sun/moon button
  (`features/shell/components/ThemeButton.tsx`) switches the attribute and stores the choice in
  `localStorage`; an inline script in `<head>` (`themeBootScript`) applies it before the first
  paint, so there is no flash. Header and footer look the same in both themes. A page that throws
  or calls `notFound()` arrives as an empty document that React draws in the browser, where that
  script does not run: `ThemeButton` applies the saved theme there.
- **Header and footer:** in `SiteFrame` (`features/shell`), which the layout of `(site)` and the 404 page use. `data-page` on the page
  wrapper tells `shell.css` whether the home rules (`Main.dc.html`) or the inner rules (the other
  artboards) apply. Links to pages that do not exist yet are `<a>` without `href` (HTML's
  placeholder link); each gets its `href` in the task that builds its page.
- **Home:** one DOM serves both artboards: `home.css` lays it out as `Main.dc.html`
  from 431 px up (with its breakpoints at 1199, 1099, 999, 767, 651, 566 and 494 px) and as
  `HomeCelular.dc.html` up to 430 px; parts drawn on only one artboard are hidden on the other.
  Item images are plain `<img>` tags (`@next/next/no-img-element` is off): they are
  already resized WebP files served by this site, so `next/image` would only resize them again.
- **Item, kit and catalog:** each page is one DOM for its two artboards, laid out by
  `item-page.css` (shared by the three), `kit-page.css` and `catalog.css` with the artboards'
  breakpoints at 1099, 899, 599 and 369 px. Between the artboards, the kit has three more: its pieces are one per
  line up to 1179 px beside the buy box and up to 767 px below it, and 359 px is for the narrowest phones. Its
  scene takes the width of the frame (`--ks` in `kit-page.css`), so a new width needs no new step. Names and cards take their quality from `q-co`, `q-ra`,
  `q-ex` or `q-ep`. A component two features need never crosses features: plain pieces go to
  `src/lib/ui/`, and the page in `src/app/` passes the rest as nodes (the home's cards and kit
  scene come from `features/catalog/components`).
- **Checkout and Pix:** `checkout.css` has both, with the artboards' class names (`co-`,
  `px-` and the shared `fl-`). The form checks itself with the same pure rules the server runs
  (`features/orders/domain/checkout.ts`). The Pix page has only what needs no charge yet.
- **Catalog filters:** the address is the only state. `parseFilters` reads it (an unknown value is
  ignored, never an error), `getCatalog` filters and orders in SQL, `catalogHref` writes every
  link. The controls are real links and a real form, so they work without JavaScript.
- **Ratings and weekly sales:** ratings come from the table `reviews` (see "Reviews"). The weekly sales are still
  only the prototype's: `weekNumbers()` (`features/catalog/server/numbers.ts`) is the one place that knows them. It
  answers `null`, and the pages leave no gap, unless `DEMO_MODE=1`: then it gives the numbers of
  `features/demo/domain/demo-numbers.ts`.
- **404 and error pages:** `src/app/not-found.tsx`, `src/app/(site)/error.tsx` (`(store)/` reuses both) and `src/app/painel/error.tsx` (texts approved by the
  owner on 2026-12-02) render `features/shell/components/StatusMessage.tsx`, centered, with the
  purchase pages' card under a small sky (`SkyMiss`); there is no artboard for them. The error
  page never shows the error; "Tentar de novo" calls Next.js's `retry()`.
- **Rendering:** two frames. `SiteFrame` (`(site)/layout.tsx`) calls `connection()`: its pages are drawn on
  each request, with who is logged in in the header (checkout, Pix, orders, login, legal texts, the search;
  the panel has its own). `StoreFrame` (`(store)/layout.tsx`) reads nothing of the visit: its pages are kept
  between visits (next bullet). The Docker build has no database, so nothing is drawn at build time. React
  `cache()` removes repeated reads inside one request.
- **Kept pages (`src/lib/store-cache.ts`):** the home, the catalog by its filters, an item and a kit
  are drawn on their first visit and then served from the server's memory (`src/lib/page-cache-handler.mjs`,
  `cacheHandler` in next.config.ts, at most 50 MB), the same for everyone. Measured locally: the home went from
  27–46 to 657 requests a second, the item from 104 to 1078.
  - **Renewed:** every writer of something these pages show calls `storeChanged()` after its transaction
    commits (items and kits, stock, a new order, an expired or cancelled one, a payment, a review, the store
    data, the ranking). The routine's writes too: it runs outside a request, so storeChanged() renews the
    pages directly, and in a request it also tells Next.js (`revalidatePath`), so the browser that made the
    change drops its copies. A new writer of what the store shows calls it too.
  - **Late at most 60 s** (`STORE_REVALIDATE`, the `revalidate` of `(store)/layout.tsx` and `expireTime` of
    next.config.ts): what changes without a write of the app (the 7 days of the weekly sales, a change made
    straight in the database). `expireTime` equal to `revalidate` also keeps `stale-while-revalidate` out of
    the header, which would let the browser's own HTTP cache answer with an old copy. Next.js's router keeps a
    page for 5 minutes (`staleTimes`, experimental): `KeptPagesFresh.tsx` asks the server again on a move once
    the browser's copy may be older than 60 s, or than a write of that tab through a route handler (a review,
    `src/lib/fresh-pages.ts`).
  - **Who is logged in** is not in a kept page: `StoreHeader.tsx` asks `GET /api/account` once the page
    arrives, and again after a logout (`ACCOUNT_CHANGED`). The account's place stays empty until then.
  - **The catalog's filters** are turned into a path by `beforeFiles` rewrites
    (`catalog/domain/kept-catalog.ts`); a search is any text, so `/itens?q=` stays the page of each visit.
  - **Not here:** a page with something of the visitor (checkout, Pix, orders, chat, panel) stays in
    `(site)/` or `painel/`. One copy of the app keeps one memory: a second copy would need a shared cache.
  - A kept page must not call `connection()`, `cookies()` or `headers()`, and neither may the root layout nor
    `src/app/not-found.tsx`, which Next.js puts in every route: Next.js then refuses the kept page at runtime
    ("changed from static to dynamic").

## Naming

- English everywhere in code, files, tables, comments and docs. Portuguese only for text shown
  on screen (the prototype's exact words) and page URLs the buyer sees (`/itens`,
  `/pedido/[numero]`, filter values like `?categoria=perolas`).
- **The word "server" alone** means the machine or the Next.js server side (`server/` folders,
  `server-only`, Server Components). The Orbelia server is always **`gameServer`** /
  `game_servers` / "game server". Never `server`, `servers` or `serverId` for it.
- Postgres names are `snake_case`, TypeScript names are `camelCase`; Drizzle maps them
  (`casing: 'snake_case'`), so `resetAt` in a schema file is `reset_at` in the database.
- Money is always whole cents (`priceCents: 1800`) and is printed with `formatBRL(cents)`.

## Glossary (Portuguese → English)

| Portuguese (product spec, plan)                                                               | English (code)                                                                                                                                                                                                                       | Where                                            |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `usuarios` · `papel` (`comprador`/`vendedor`/`dona`)                                          | `users` · `role` (`buyer`/`seller`/`owner`)                                                                                                                                                                                          | `src/db/schema`                                  |
| `servidores` (servidor do jogo) · `ultimos_nicks`                                             | `game_servers` · `last_nicks`                                                                                                                                                                                                        | `src/db/schema`                                  |
| `getServidorAtual()`                                                                          | `getCurrentGameServer()`                                                                                                                                                                                                             | `features/game-servers/server/queries.ts`        |
| `vendedores`, `categorias`, `items` (`tipo`, `servidor`), peças do kit                        | `sellers`, `categories`, `items` (`kind`, `gameServerId`), `kit_pieces`                                                                                                                                                              | `src/db/schema`                                  |
| `qualidade`: `comum`, `raro`, `excelente`, `epico`                                            | `quality`: `common`, `rare`, `excellent`, `epic`                                                                                                                                                                                     | `src/db/schema`                                  |
| `precoCentavos`, `totalCentavos`, `estoque`, `ativo`, `precoSeparadoCentavos`                 | `priceCents`, `totalCents`, `stock`, `active`, `separatePriceCents`                                                                                                                                                                  | `src/db/schema`                                  |
| `configuracoes` · `getConfiguracoes()`                                                        | `settings` · `getSettings()`                                                                                                                                                                                                         | `features/settings/server/queries.ts`            |
| `prazoEntregaTexto`, `valorMinimoCentavos`, `prazoPixMinutos`, `confirmacaoAutomaticaDias`    | `deliveryMinutes` (the sentence is `deliveryTimeText(settings)`), `minOrderCents`, `pixExpiryMinutes`, `autoConfirmDays`                                                                                                             | `settings`                                       |
| `horarioAtendimento`, `avisoForaDoHorario`, `dadosLegais`, `termos`/`reembolso`/`privacidade` | `opensAtHour` and `closesAtHour` (the sentences are `businessHoursText(settings)` and `offHoursNotice(settings)`), `legalName`/`legalTaxId`/`legalCity`/`legalEmail`, `terms*`/`refund*`/`privacy*` (`Text`, `Version`, `UpdatedAt`) | `settings`                                       |
| `nivel`, `atributos`, `unidadeVenda`, `imagem`, `posicaoNoRanking`, `ordem`, `icone`          | `level`, `attributes`, `saleUnit`, `imageKey`, `rankingPosition`, `sortOrder`, `icon`                                                                                                                                                | `items`, `categories`, `game_servers`            |
| peça do kit: `papel` (Roupa · Chapéu · Arma)                                                  | `kit_pieces.role` (`outfit`, `hat`, `weapon`)                                                                                                                                                                                        | `src/db/schema`                                  |
| `nomeExibicao`, `avatarUrl`                                                                   | `users.name`, `users.image` (Better Auth's field names)                                                                                                                                                                              | `src/db/schema`                                  |
| `pedidos`, `mensagens`, `avaliacoes`                                                          | `orders`, `messages`, `reviews`                                                                                                                                                                                                      | `src/db/schema`                                  |
| `StatusPedido` (`aguardando_pagamento` … `cancelado`)                                         | `OrderStatus` (`awaiting_payment`, `paid`, `paid_out_of_stock`, `shipped`, `delivered`, `expired`, `cancelled`)                                                                                                                      | `features/orders/domain/order-status.ts`         |
| `transicionar(...)`                                                                           | `transitionOrder(...)`                                                                                                                                                                                                               | `features/orders/server/transition.ts`           |
| `formatarReais(centavos)`                                                                     | `formatBRL(cents)`                                                                                                                                                                                                                   | `src/lib/money.ts`                               |
| `getUsuarioAtual()` · `exigirPapel(u, papeis)`                                                | `getCurrentUser()` · `requireRole(user, roles)`                                                                                                                                                                                      | `features/auth/server/session.ts`                |
| `souDona`, `souVendedorDoItem`, `souVendedorDoPedido`, `souCompradorDoPedido`                 | `isOwner`, `isSellerOfItem`, `isSellerOfOrder`, `isBuyerOfOrder`                                                                                                                                                                     | `features/auth/domain/access.ts`                 |
| `salvarImagem(arquivo)` · `urlDaImagem(chave, tamanho)`                                       | `saveImage(file)` · `imageUrl(key, size)`                                                                                                                                                                                            | `features/media/server/images.ts`                |
| `reservar(itemId, qtd)` · `devolver(itemId, qtd)`                                             | `reserveStock(tx, itemIds, quantity)` · `releaseStock(tx, itemIds, quantity)`                                                                                                                                                        | `features/catalog/server/stock.ts`               |
| `criarPix(pedido)` · `buscarPagamento(id)`                                                    | `createPixCharge(order)` · `fetchPayment(id)`                                                                                                                                                                                        | `features/payments/server/`                      |
| `avisarVendedor(pedido)`                                                                      | `notifySeller(order)`                                                                                                                                                                                                                | `features/notifications/server/notify-seller.ts` |

## Checklist for a new server action or route

Server actions and route handlers are public endpoints, whoever the page was meant for.

1. **Authenticate**: get the current user; refuse if the action needs one and there is none.
2. **Authorize**: check the user may do this to this record (owner, seller of the item, buyer of
   the order) with `requireRole` or a rule of `features/auth/domain/access.ts` (see "Roles and
   access"). There is no proxy to lean on ("Security baseline").
3. **Validate** every input with Zod, including ids from the URL.
4. **Check the origin** in a route handler that writes: `isSameOrigin(request)` (`@/lib/same-origin`).
   Server actions already do it.
5. **Rate limit** public endpoints: declare a `RateLimit` constant in the feature and call
   `hit(limit, await clientIp())` from `@/lib/rate-limit`.
6. **Return only the columns needed**: select explicit columns; never send a whole row that
   carries an e-mail or a token.

## Security baseline

- `src/lib/env.ts` validates every variable at boot; `DEMO_MODE=1` is refused when
  `APP_ENV=production`; outside `local` the site URL must be https. `APP_ENV` has no default: a
  deploy that forgets it does not start (it would otherwise run with the local rules), and
  `scripts/docker-smoke.sh` checks that on the built image.
- The visual base needed no CSP change: the font is self-hosted (`font-src 'self'`),
  the header and footer use inline SVG only, and the inline theme script is covered by the
  `'unsafe-inline'` the policy already keeps for Next.js's own inline scripts (a hash for it would
  turn `'unsafe-inline'` off and break those).
- Storage images keep `img-src 'self' data: blob:` unchanged, with no storage origin:
  the browser loads them from this site at `/imagens/<id>/<size>.webp`, a route that checks the id
  (a UUID) and size (`thumb` or `full`), streams the object from the storage and answers with a
  one-year immutable cache (the key never changes for one image; a new upload gets a new id). The
  bucket can therefore stay private, and must: it also has the photos of the order chat. `S3_PUBLIC_URL` is no longer read by any page; retiring it
  from every environment is a follow-up.
- **Search engines**: `src/app/robots.ts` and `sitemap.ts` and the root
  layout's `generateMetadata` read APP_ENV on each request (one image serves every stage):
  outside production robots.txt says `Disallow: /` and every page is `noindex`. The sitemap lists the home,
  `/itens`, every active item and kit of the current game server and the legal texts. Each public page names its
  `alternates.canonical` (`/itens` with filters points to `/itens`). Item and kit pages carry a schema.org
  `Product` (`catalog/domain/product-data.ts`), whose `<`, `>` and `&` leave escaped.
- Security headers on every route (`src/lib/security-headers.ts`, wired in `next.config.ts`):
  a static Content Security Policy (no per-request nonce, so pages stay cacheable; the reason is
  written above the policy), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`,
  no `X-Powered-By`, and HSTS from every production build. `next.config.ts` headers are frozen at build
  time and one image serves staging and production, so nothing there depends on APP_ENV; a browser ignores
  HSTS over plain http, which is how the site runs locally. `next dev` leaves it out.
- **No proxy** (`src/proxy.ts` or `middleware.ts`; `tests/architecture.test.ts` refuses one). With a proxy,
  Next.js keeps up to 10 MB of every request body in memory before any route runs, even an anonymous POST
  to a page. Without it a page answers a POST without reading the body (measured:
  `200` 50 ms after a 9 MB upload began), a server action reads at most 1 MB, and a route handler reads
  with `readBody`. A redirect or a header that seems to need a proxy goes in `next.config.ts` or the route.
- **Time limits**: every connection of the pool (`src/db/client.ts`,
  `DB_TIMEOUTS`) has `statement_timeout` 20 s (lock waits included), `idle_in_transaction_session_timeout`
  60 s and TCP keepalive after 10 s of silence; migrations use their own connection, without them. Never a
  client `query_timeout`: inside a Drizzle transaction it can put back in the pool a connection still in it. The
  storage client (`STORAGE_LIMITS`, `media/server/storage.ts`) gives up after 3 s to connect or 10 s without
  an answer, and tries twice; `throwOnRequestTimeout` is needed, or the SDK only logs a warning.
- **Behind a proxy:** the image sets `KEEP_ALIVE_TIMEOUT=65000`, longer than the 60 s a proxy in front
  usually keeps a connection, and checks its health every 30 s.
- The login changed one CSP directive: `form-action` names Discord and Google, because the
  login buttons are forms that redirect there. Profile pictures are not loaded, so `img-src` is
  unchanged. Starting a login, the callback and the password attempts are rate limited per visitor
  (`src/features/auth/server/limits.ts`).
- The rate limiter trusts `X-Real-IP` (set by the reverse proxy), then the last
  `X-Forwarded-For` hop; earlier hops can be forged by the client.
- The Docker image runs as the `node` user, migrates on boot (with an advisory lock, so two
  copies never race) and exits when a boot check fails, so a broken deploy is visible.

## Tests

| Kind         | Files                        | Runs against                                                                                                                                                                                                                                                                                                                         | Command          |
| ------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| Unit         | `*.test.ts` next to the file | nothing (pure code)                                                                                                                                                                                                                                                                                                                  | `pnpm test:unit` |
| Integration  | `*.int.test.ts` next to file | real Postgres, a database of this checkout's own (recreated, migrated and dropped by `src/test/integration-setup.ts`)                                                                                                                                                                                                                | `pnpm test`      |
| Architecture | `tests/architecture.test.ts` | ESLint API + file system                                                                                                                                                                                                                                                                                                             | `pnpm test:unit` |
| End to end   | `e2e/*.spec.ts`              | the production build booted on an empty `marketplace_e2e` database, at 375 and 1440 px; `order.spec.ts` and then `checkout.spec.ts` run last and alone, because they write orders and stock. A real iPhone (WebKit) and a real Android, with touch, run `focus.spec.ts` and then `phone.spec.ts`, the way from the search to the Pix | `pnpm e2e`       |
| Image        | `scripts/docker-smoke.sh`    | the Docker image                                                                                                                                                                                                                                                                                                                     | CI job `docker`  |

Integration tests that store images use the local storage container; CI runs the same RustFS image as a
service. Catalog test rows come from the helpers in `src/test/catalog.ts`; tests outside
`features/media` that store images create their bucket with `ensureTestBucket()` from
`src/test/storage.ts`.

Two worktrees can run `pnpm test` at the same time on the same containers: the name of every test
database and bucket ends with `checkoutId` (`src/test/database.ts`), made from the folder of the
checkout. `pnpm e2e` cannot: its database (`marketplace_e2e`) and its ports (3100 and 3101) are fixed.

Tests empty tables with `emptyTables()` (`src/test/empty-tables.ts`, behind `resetCatalog()` and `resetAuth()`),
never with `TRUNCATE`: it makes a new file per table and index each time, and the next `DROP DATABASE` on the
server then waits over a minute for the disk. After it rows may come in any order, so a test that compares
rows orders them.

A test never ends with its own work still running: the next one empties the same tables and would
deadlock with it. Races go through `race()` or `whileLocked()` (`src/test/race.ts`), which wait for every
call also when they fail; nothing else opens a transaction with `pool.connect()` in a test.

**Demo data:** `pnpm seed` writes the prototype's game server, seller, categories, items, kit,
`settings` row and one account per role from the typed lists in
`src/features/demo/domain/demo-data.ts`. Each row is an upsert on its natural key (slug, e-mail,
`settings.id`), so a second run restores the demo values and adds nothing; images are uploaded
only for rows without one. It refuses `APP_ENV=production`. Tests that need the demo rows read
the same lists.

**Demo orders:** the demo buyer has four orders with their chats (`demoOrders`), found again by a fixed
`checkoutKey`. `pnpm seed` puts their state, dates and chat back as they were, deletes their reviews and takes
no stock.

**Demo reviews:** the prototype's ratings (`demoRatings`, `features/demo/domain/demo-reviews.ts`) become 355 reviews
of made-up buyers, each with its delivered order, so the pages read them like any other. Those orders have no
chat, and their `provider` is `demo`: out of demo mode no page shows or counts them.

Tests are written before the code. Never SQLite, never a mocked database.

## Adding an environment variable

1. Add it to the Zod schema in `src/lib/env.ts` (trimmed, empty means unset) and to the `Env`
   type with a TSDoc line; give it a default only if a local default is safe.
2. Add a case to `src/lib/env.test.ts`.
3. Add it to `.env.example` with a one-line comment and no real secret.
4. Read it as `env.yourName` from `@/lib/env`, never from `process.env`.
5. Set it on staging and production before the deploy that needs it.

## Next.js version notes

Before deciding a Next.js detail, read the docs shipped with the installed version:
`node_modules/next/dist/docs/`. Options used and why they are safe: `output: 'standalone'`,
`reactCompiler` and `typedRoutes` are stable in 16.4; `next typegen` generates route types for
`pnpm typecheck`; `agentRules: false` stops `next dev` from writing an `AGENTS.md` (this repo
keeps those rules in `CLAUDE.md`).

A `<Link>` to the address already in the bar does nothing in 16.4: the router scrolls only when the hash
changes, so "Mais vendidos" of the header worked once and then stayed put with `/#mais` in the bar. A link to
a section of a page (`/#mais`) or to the home from its own header is `SamePageLink`
(`features/shell/components/`), which scrolls there again on the next frame, after the phone's menu closed (it
sits above the page, and Safari has no scroll anchoring to make up for it). A plain `<a href="#…">` inside one
page (the item's rating line) is the browser's own link and already scrolls every time.
