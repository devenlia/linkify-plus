# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
pnpm install
LINKIFY_PASSWORD=dev pnpm dev    # http://localhost:5173, DB at ./data/linkify.db
pnpm check                       # svelte-check + tsc — the only automated verification in the repo
pnpm build && pnpm start         # adapter-node build into build/, then run it
docker compose up -d --build     # needs LINKIFY_PASSWORD and ORIGIN in .env
```

There is **no test suite and no test runner**. `pnpm check` plus running the app is the full verification loop; don't invent a `pnpm test`.

**Node 24+ is mandatory** (`engine-strict=true`). The app uses the built-in `node:sqlite`, which is the reason the project has zero runtime dependencies and the Docker image needs no compiler.

## Architecture

SvelteKit 2 / Svelte 5 (runes forced on in `vite.config.ts`) with a single SQLite file. Everything server-side lives under `src/lib/server/`, which SvelteKit refuses to bundle into client code.

### Database layer (`src/lib/server/db/`)

- `index.ts` exports a **process-wide singleton connection** cached on `globalThis` (survives HMR) and short-circuits to `undefined` when `building` is true, so `vite build` never opens a file. Also exports `tx()` — `node:sqlite` has no transaction helper — and `now()` for the second-precision integer timestamps used everywhere.
- Migrations are numbered `.sql` files in `migrations/`, pulled in with `import.meta.glob(..., '?raw', eager)` so they land **inside the bundle** — reading them from disk would break in the container, where only `build/` is copied. The runner applies anything above `PRAGMA user_version` in a transaction. Adding a migration = dropping in `00N_name.sql`; never edit an applied one.
- Each module (`links`, `categories`, `icons`, `tags`, `settings`) declares a private `Row` type for the snake_case SQL shape and a `toX()` mapper to the camelCase domain type in `$lib/types.ts`. Keep that boundary: snake_case never escapes `db/`.
- Tags are **first-class**: they own a colour and survive with no links attached. The orphan purge that used to run inside `setLinkTags`/`deleteLink` is gone on purpose — it would delete a tag the moment it was created in the tag manager. Deletion is explicit only.

### Favicons are the non-obvious part

`src/lib/server/favicon.ts` fetches the page, parses `<link rel=icon>` candidates (Apple touch > SVG > largest raster), sniffs the bytes rather than trusting `content-type`, and stores the blob in the `icons` table keyed by **origin** — a second link to the same host costs no request. Blobs are served from `/icons/[hash]` with an immutable one-year cache because the path is a content hash. `links.ts` `SELECT` deliberately never touches `icons.data`; the blob leaves only through that route.

**Failures are cached too.** A failed lookup writes a `FailureCode` (see `$lib/types.ts`, which also owns the German user-facing messages) and is remembered for 24h. Two things bypass that: `{ force: true }` from the "Icon neu laden" action, and a `cert` failure once `LINKIFY_INSECURE_TLS=1` is on. `LINKIFY_INSECURE_TLS` sets `NODE_TLS_REJECT_UNAUTHORIZED=0` process-wide at import time via `hooks.server.ts`.

Fetching private/LAN addresses is **intentional** — it's a homelab dashboard, and only an authenticated user can add links. Don't add SSRF address filtering.

### Bundled icon sets

`src/lib/server/icons.ts` bundles Lucide and Simple Icons (~5,500 icons, 4.8 MB of path data) via `?raw` imports and parses them lazily on first use. They are **server-only on purpose**: the client bundle must not grow by megabytes, and a CDN is not an option because the container routinely runs without internet access.

Two paths reach the browser, and nothing else: `/api/icons` returns at most 120 search hits, and `+page.server.ts` resolves each category's icon into the page payload as `CategoryView.iconSvg`. If you render a category icon anywhere new, resolve it server-side rather than reaching for the sets from a component.

`categories.icon` stores an Iconify id (`lucide:server`). Values without a `:` are legacy emoji from before the library and still render through `CategoryIcon.svelte`'s fallback — keep that path. Search matches icon names, aliases, and a German synonym table, without which most German queries return nothing.

### The logo library is deliberately not like the icon sets

`static/logos/` holds ~2,300 service logos vendored from dashboard-icons by `pnpm logos:sync`, and `src/lib/server/logo-index.json` (~92 KB) is the search index behind `/api/logos`. The artwork is served as plain static files and never enters the process.

That split is the whole point. The first version bundled the logos as one 6.5 MB JSON and parsed it like the icon sets: it cost **138 MB of RSS**. As static files the same library costs about 3 MB. If you are tempted to "unify" this with `server/icons.ts`, measure first. The icon sets stay in-process because they are rendered as inline SVG so they can inherit `currentColor`; logos are full-colour artwork in an `<img>`, which has no such requirement.

The sync script strips scripts, event handlers, `<foreignObject>` and off-host references from the upstream SVGs. That sanitising is the only thing standing between a third-party SVG and someone opening `/logos/<name>.svg` directly, since static files carry no CSP header — keep it if you touch that script.

A link's icon comes from one of three modes, derived from `links.icon_override` and never stored separately (`iconModeOf` in `$lib/types.ts`): empty means the fetched favicon, `lucide:server` means the icon library, `logo:jellyfin` means this one. Anything else is a pasted image URL or a legacy emoji.

### Auth

Stateless: the session cookie is `<expiry>.<hmac>`, so logins survive restarts. The signing secret comes from `LINKIFY_SECRET` or is generated once into the `settings` table. `LINKIFY_PASSWORD` unset means **no auth at all** (warned at boot, deliberate for trusted networks). The gate is `hooks.server.ts`: it sets `locals.authed`, allows `/login` and `/health`, redirects unauthenticated GETs, and 401s every non-GET — form actions are covered by that single check, not per-action.

Cookie `secure` follows the request protocol, not `NODE_ENV`, because homelab installs are commonly plain HTTP on the LAN.

### Client

- Mutations go through **form actions on `/` with `use:enhance`**, so the app works without JS. `fetch('?/action')` is used only for drag-drop reordering. After a successful action, dialogs call `invalidateAll()`.
- `src/lib/stores/ui.svelte.ts` is a single `$state` class instance (`ui`) for reorder mode, search query, tag filter, theme, `topHit` (the first search result, which the layout's `/`-key handler opens on Enter) **and the open state of every dialog** — the add menu lives in the header (layout) while the dialogs are rendered by the dashboard (page), so that state has to be shared. Click counts are fired with `navigator.sendBeacon` to `/api/click` so opening a link is never delayed.
- There is no edit mode. Editing is always reachable through a pencil that appears on hover and on `group-focus-within`; the reorder toggle only gates dragging and the move buttons.
- Drag & drop in `+page.svelte` keeps a `working` copy of the link list for optimistic preview, then persists only the categories whose order actually changed. Keyboard `←/→` nudge buttons are the accessible equivalent — keep both working.
- Tailwind v4 is configured **CSS-first in `src/app.css`** (`@theme` brand palette, `@custom-variant dark`, `@utility tile-grid`). There is no `tailwind.config.js`. Dark mode is a `.dark` class set pre-paint by the inline script in `app.html`.

### Language

UI strings and user-facing error messages are **German**; code, comments, and commit messages are English. Match that when adding anything.

### Environment variables

Read via `$env/dynamic/private` so a single image works everywhere. `ORIGIN` must match the URL the app is actually opened with or every POST fails with "Cross-site POST form submissions are forbidden" — the most common deployment issue. See `.env.example` and the README table for the rest.
