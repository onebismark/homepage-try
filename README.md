# home.lordbismark.me

My private developer homepage ("My Workspace"): clock, search with a chosen engine and `!` shortcuts, quick links, most visited, a Workspace with a notebook, to-dos, Markmix Digital, site status and small tools, and dev resources.

- **Private.** A passphrase only I know opens it. Without it, every page goes to `/login` and the data routes answer 401. Five wrong tries from one place, or 25 in total, lock guessing for 15 minutes.
- **Stays signed in.** After the passphrase, this device stays signed in for 30 days and renews itself while used, so refreshing never logs out. Only the Log out button does, after confirming. Changing the passphrase logs out every device.
- **Not on search engines.** `noindex` in the pages, an `X-Robots-Tag` header on every response, and `robots.txt` disallows everything.
- **Saved in Supabase.** Notes, to-dos, your own quick links, most visited and the chosen engine live in the lordbismark.me Supabase project (`hp_*` tables, Row Level Security on, no public access). Changes are kept in the browser first, so nothing is lost offline.

- **Edit mode.** Tap ✏️ (top right) to change quick links, the greeting name, resources, the Markmix Digital tab, personal links, the sites to check, footer sayings and text, and the lock screen (a picture or letters, a title and a line under it). Everything saves to Supabase.
- **Site status** checks your sites from the server (`/api/status`), using the list you set in edit mode.
- **Installs as an app** (PWA) with the Markmix mx icon in the workspace colours, and shows a loading bar while it works.

No build step: plain HTML, CSS and JavaScript, plus small serverless routes in `api/`.

## Setup (already done for home.lordbismark.me)

### 1. Vercel environment variables (Production)

| Name | Value | Private? |
| --- | --- | --- |
| `HOME_PASSPHRASE` | Your passphrase (at least 8 characters; a few words is best) | Yes, mark it Sensitive |
| `SUPABASE_URL` | `https://tyrjgxatksbqjpsrldom.supabase.co` | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Same secret key as lordbismark.me | Yes, mark it Sensitive |

Then Settings → Domains: add `home.lordbismark.me`. (It used to live at 999.msbundle.store; that address was removed and doesn't forward here.)

### 2. Cloudflare DNS

DNS → Add record: `CNAME`, name `home`, target `cname.vercel-dns.com` (or what Vercel shows). Proxied or DNS only both work. If proxied, SSL/TLS mode must be **Full (strict)**.

## Keyboard

`/` search · `Ctrl+Enter` search in a new tab · `N` new note · `?` all shortcuts · `Alt+Shift+F` focus mode · `Alt+Shift+Enter` full screen.
