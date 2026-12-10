# Setup: login keys and the order notice

Everything here is optional on a developer machine: without keys, that login button is not shown, and
without the webhook no notice is sent. Production needs the login keys and `BETTER_AUTH_SECRET`.

## The values

| Variable                  | What it is for                                                       | Where it comes from |
| ------------------------- | -------------------------------------------------------------------- | ------------------- |
| `DISCORD_CLIENT_ID`       | Tells Discord which site asks for the login (public)                 | Step 1              |
| `DISCORD_CLIENT_SECRET`   | Proves to Discord that the request came from this server             | Step 1              |
| `GOOGLE_CLIENT_ID`        | The same, for Google (public)                                        | Step 2              |
| `GOOGLE_CLIENT_SECRET`    | The same, for Google                                                 | Step 2              |
| `BETTER_AUTH_SECRET`      | Signs the session cookie (32 characters or more; required off local) | Step 3              |
| `DISCORD_WEBHOOK_PEDIDOS` | The Discord channel told about each paid order (optional)            | Step 4              |

⚠️ Every `*_SECRET` and the webhook address are secrets: never commit them.

## Step 1 · Discord login

1. Open <https://discord.com/developers/applications> and create an application.
2. In **OAuth2**, copy the **Client ID** (`DISCORD_CLIENT_ID`) and reset the secret to copy it
   (`DISCORD_CLIENT_SECRET`).
3. In **Redirects**, add `http://localhost:3000/api/auth/callback/discord` and, for each deployed site,
   `https://<your-domain>/api/auth/callback/discord`.

The site asks only for `identify` and `email`.

## Step 2 · Google login

1. Create a project in <https://console.cloud.google.com/> and set up the OAuth consent screen (external).
2. Create an OAuth client of type **Web application**.
3. Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google` and
   `https://<your-domain>/api/auth/callback/google`.
4. Copy the client ID (`GOOGLE_CLIENT_ID`) and the client secret (`GOOGLE_CLIENT_SECRET`).

## Step 3 · Session secret

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Put the result in `BETTER_AUTH_SECRET` on every deployed stage (one value per stage).

## Step 4 · Order notice on Discord (optional)

1. In a private Discord channel: **Edit channel → Integrations → Webhooks → New webhook**.
2. Copy the webhook URL into `DISCORD_WEBHOOK_PEDIDOS`. It looks like
   `https://discord.com/api/webhooks/<id>/<token>`.

When a Pix is approved, the channel gets the order number, the item, the quantity and the buyer's in-game
nick, with a link to the order. The buyer's e-mail is never sent, and nobody is mentioned.

## Check

| Test                                              | Expected                                            |
| ------------------------------------------------- | --------------------------------------------------- |
| `/entrar` → **Entrar com Discord**                | Back on the page you came from, logged in           |
| `/entrar` → **Entrar com Google**                 | The same                                            |
| Both with the same verified e-mail                | One account, not two                                |
| The server does not start: "must be set together" | Only the ID or only the secret of a provider is set |

Restart `pnpm dev` after changing `.env`, and use `localhost` (not `127.0.0.1`): the address must match the
registered redirect.
