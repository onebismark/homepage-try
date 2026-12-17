# home.lordbismark.me

My private developer homepage: search with a chosen engine and `!` shortcuts, links, Markmix Digital and personal links, a notebook, to-dos, site status, weather, a focus timer, small dev tools, recent GitHub repos and reading lists.

- **Private.** Cloudflare Access asks for my email before anything loads. The site also checks the Access token itself (`middleware.js`), so the `vercel.app` address and any other address only show "This page is private."
- **Not on search engines.** `noindex` in the page, an `X-Robots-Tag` header on every response, and `robots.txt` disallows everything.
- **Saved in Supabase.** Notes, to-dos, links and settings live in the lordbismark.me Supabase project, in the `hp_notes`, `hp_todos`, `hp_links` and `hp_settings` tables. Row Level Security is on with no public access; only this site's server can reach them.
- **Works offline.** Every change is kept in the browser first and sent in order. If the connection or the database is down, changes wait and go through when it is back.
- **Stays signed in.** Refreshing never logs you out. Only the Log out button does, after you confirm. How long a sign-in lasts is the Access "session duration".

No build step: plain HTML, CSS and JavaScript, plus three small serverless routes in `api/`.

## Setup

### 1. Vercel

Use the Vercel project already connected to this repo, or create one: Framework **Other**, no build command, no output directory.

Settings → Environment Variables (Production):

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | Same as lordbismark.me |
| `SUPABASE_SERVICE_ROLE_KEY` | Same secret key as lordbismark.me (server only) |
| `CF_ACCESS_TEAM_DOMAIN` | e.g. `yourteam.cloudflareaccess.com` |
| `CF_ACCESS_AUD` | The Access application's AUD tag (step 3) |
| `ALLOWED_EMAIL` | `agyapongb01@gmail.com`, or several separated by commas (optional, extra lock) |

Settings → Domains: add `home.lordbismark.me` and remove `999.msbundle.store`.

### 2. Cloudflare DNS

DNS → Add record: `CNAME`, name `home`, target `cname.vercel-dns.com`, **Proxied** (orange cloud; Access only works when proxied). SSL/TLS mode should be **Full (strict)**.

### 3. Cloudflare Access

Zero Trust → Access → Applications → Add an application → **Self-hosted**.

- Name: Home. Session duration: **1 month** (or what you prefer).
- Public hostname: `home.lordbismark.me`.
- Policy: Action **Allow**, Include → **Emails** → `agyapongb01@gmail.com`.
- Login method: **One-time PIN** (a code is emailed to you).

After saving, open the application, copy the **Application Audience (AUD) Tag** into `CF_ACCESS_AUD`, and your team domain (Zero Trust → Settings → Custom Pages) into `CF_ACCESS_TEAM_DOMAIN`. Redeploy.

## Keyboard

`/` search · `Ctrl+Enter` search in a new tab · `Alt+E` next engine · `N` new note · `T` add a to-do · `Alt+T` light or dark · `?` all shortcuts.
