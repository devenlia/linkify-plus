# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
pnpm install
LINKIFY_PASSWORD=dev pnpm dev    # http://localhost:5173, DB at ./data/linkify.db
pnpm check                       # svelte-check + tsc
pnpm test                        # Vitest: server, DB, actions, routes (in-memory DB, mocked fetch)
pnpm test:e2e                    # vite build, then Playwright against the build (Chromium)
pnpm exec vitest run src/lib/server/favicon.test.ts   # a single Vitest file
pnpm exec playwright test categories                  # a single E2E file (needs a fresh build)
pnpm build && pnpm start         # adapter-node build into build/, then run it
pnpm build && pnpm screenshots   # regenerate docs/screenshots/ from seeded demo data
docker compose up -d --build     # needs LINKIFY_PASSWORD and ORIGIN in .env
```

CI runs `check`, `test`, `build` and the Playwright suite; a fix should come with a test that fails without it.
User-visible changes get a line under `Unreleased` in `CHANGELOG.md`; contributor-facing docs live in `CONTRIBUTING.md` and `SECURITY.md`.

**Node 24+ is mandatory** (`engine-strict=true`). The app uses the built-in `node:sqlite`, which is the reason the project has zero runtime dependencies and the Docker image needs no compiler.

## Architecture

SvelteKit 3 / Svelte 5 (runes forced on in `vite.config.ts`) with a single SQLite file. `#lib` is a `package.json` subpath import (SvelteKit 3 dropped `$lib`), so imports carry their extension: `#lib/types.ts`. Everything server-side lives under `src/lib/server/`, which SvelteKit refuses to bundle into client code.

### Database layer (`src/lib/server/db/`)

- `index.ts` exports a **process-wide singleton connection** cached on `globalThis` (survives HMR) and short-circuits to `undefined` when `building` is true, so `vite build` never opens a file. Also exports `tx()` — `node:sqlite` has no transaction helper — and `now()` for the second-precision integer timestamps used everywhere.
- Migrations are numbered `.sql` files in `migrations/`, pulled in with `import.meta.glob(..., '?raw', eager)` so they land **inside the bundle** — reading them from disk would break in the container, where only `build/` is copied. The runner applies anything above `PRAGMA user_version` in a transaction. Adding a migration = dropping in `00N_name.sql`; never edit an applied one.
- Each module (`links`, `categories`, `icons`, `tags`, `settings`) declares a private `Row` type for the snake_case SQL shape and a `toX()` mapper to the camelCase domain type in `#lib/types.ts`. Keep that boundary: snake_case never escapes `db/`.
- Categories nest **one level deep** (`parent_id`): a parent is always top-level and a category with children cannot become a child. The actions enforce that, not the schema. `listCategories()` returns parents each followed by their own children, so the list renders as is. Deleting a parent promotes its children (`ON DELETE SET NULL`). `sort_mode` (`manual` | `name` | `clicks`) only changes the display order (`sortLinks` in `#lib/types.ts`); the stored `sort_index` stays untouched, and the move buttons are hidden for sorted categories.
- Dashboard settings (`layout`, `frequentRows`, `iconPlates`) are **per browser**, not per instance: `server/ui-settings.ts` keeps them in the `lp_ui` cookie, ready to move to a user once accounts exist. The instance only sets defaults, through `LINKIFY_LAYOUT`, `LINKIFY_FREQUENT_ROWS` and `LINKIFY_ICON_PLATES`; don't add instance-wide settings to the database. Everything goes through `parseUiSettings`, so a bad value falls back to the default instead of breaking the page.
- Tags are **first-class**: they own a colour and survive with no links attached. The orphan purge that used to run inside `setLinkTags`/`deleteLink` is gone on purpose — it would delete a tag the moment it was created in the tag manager. Deletion is explicit only.

### Favicons are the non-obvious part

`src/lib/server/favicon.ts` fetches the page, parses `<link rel=icon>` candidates (Apple touch > SVG > largest raster), sniffs the bytes rather than trusting `content-type`, and stores the blob in the `icons` table keyed by **origin** — a second link to the same host costs no request. Blobs are served from `/icons/[hash]` with an immutable one-year cache because the path is a content hash. `links.ts` `SELECT` deliberately never touches `icons.data`; the blob leaves only through that route.

The page title is per URL, not per origin, so it is never cached: `resolveSite` fetches the page again for a known origin unless called with `{ title: false }` (the link form does that when a name was typed). A forced reload that fails keeps the icon the origin already had. Relative icon paths resolve against the URL the page was *redirected to*, and `mask-icon` is ignored (it is a monochrome silhouette).

`/icons/[hash]` serves third-party bytes from our origin, so it sends `Content-Security-Policy: default-src 'none'; sandbox` and `nosniff` — an SVG favicon could otherwise run script when opened directly. Keep those headers.

**Failures are cached too.** A failed lookup writes a `FailureCode` (see `#lib/types.ts`; the user-facing messages live under `favicon` in the i18n dictionaries) and is remembered for 24h. Two things bypass that: `{ force: true }` from the "Reload icon" action, and a `cert` failure once `LINKIFY_INSECURE_TLS=1` is on. `LINKIFY_INSECURE_TLS` sets `NODE_TLS_REJECT_UNAUTHORIZED=0` process-wide at import time via `hooks.server.ts`.

Fetching private/LAN addresses is **intentional** — it's a homelab dashboard, and only an authenticated user can add links. Don't add SSRF address filtering.

### Bundled icon sets

`src/lib/server/icons.ts` bundles Lucide and Simple Icons (~5,500 icons, 4.8 MB of path data) via `?raw` imports and parses them lazily on first use. They are **server-only on purpose**: the client bundle must not grow by megabytes, and a CDN is not an option because the container routinely runs without internet access.

Two paths reach the browser, and nothing else: `/api/icons` returns at most 120 search hits, and `+page.server.ts` resolves each category's icon into the page payload as `CategoryView.iconSvg`. If you render a category icon anywhere new, resolve it server-side rather than reaching for the sets from a component.

`categories.icon` stores an Iconify id (`lucide:server`). Values without a `:` are legacy emoji from before the library and still render through `CategoryIcon.svelte`'s fallback — keep that path. Search matches icon names, aliases, and a German synonym table, without which most German queries return nothing. The table stays active whatever `LINKIFY_LANG` says.

### The logo library is deliberately not like the icon sets

`static/logos/` holds ~2,300 service logos vendored from dashboard-icons by `pnpm logos:sync`, and `src/lib/server/logo-index.json` (~92 KB) is the search index behind `/api/logos`. The artwork is served as plain static files and never enters the process.

That split is the whole point. The first version bundled the logos as one 6.5 MB JSON and parsed it like the icon sets: it cost **138 MB of RSS**. As static files the same library costs about 3 MB. If you are tempted to "unify" this with `server/icons.ts`, measure first. The icon sets stay in-process because they are rendered as inline SVG so they can inherit `currentColor`; logos are full-colour artwork in an `<img>`, which has no such requirement.

`scripts/svg-sanitize.mjs` strips scripts, event handlers, `<foreignObject>` and every href that is not a fragment or `data:image/`, repeating until nothing changes, then rejects any file that still looks active. `scripts/svg-sanitize.test.ts` also runs it over every committed logo. That sanitising is the only thing standing between a third-party SVG and someone opening `/logos/<name>.svg` directly, since static files carry no CSP header — keep it if you touch that script.

A link's icon comes from one of three modes, derived from `links.icon_override` and never stored separately (`iconModeOf` in `#lib/types.ts`): empty means the fetched favicon, `lucide:server` means the icon library, `logo:jellyfin` means this one. Anything else is a pasted image URL or a legacy emoji.

**Icon contrast.** About 470 logos ship a light and a dark variant; the sync script writes those files too and records `[light-theme file, dark-theme file]` under `themed` in the index. Upstream's `colors.light/dark` labels are unreliable (`portainer-dark` is the light artwork), so the script ranks variants by the luminance of their fills instead. `LinkIcon` renders both files and lets `dark:` pick. Every other image icon goes through the `plate` action (`#lib/actions/plate.ts`): it samples the image in a 32×32 canvas and sets `data-plate` when most opaque pixels lack contrast against the tile, and `app.css` turns that into a background. Cross-origin images taint the canvas and simply get no plate. Re-vendor a pinned upstream commit with `LOGOS_REF=<sha> pnpm logos:sync`.

### Import and export

`GET /export` returns the JSON backup (`server/backup.ts`, SQL in `db/transfer.ts`). It never includes the `settings` table, which holds the session secret. `parseBackup` validates the whole file before `replaceContent` swaps everything in one transaction; anything that would lose data is refused with the path of the bad entry. A new column on links, categories or tags has to be added to `db/transfer.ts` and `backup.ts` as an **optional** field, or restores silently drop it; bump `FORMAT` only when older releases could not read the file.

`server/bookmarks.ts` reads the browsers' Netscape HTML. Preview and confirmation both upload the file, so the server keeps no state in between. New links get their icons from `server/icon-queue.ts` (in-process, four sites at a time), and the page polls while `data.pendingIcons` is not 0.

Uploads need `BODY_SIZE_LIMIT` (32M in the Dockerfile and `scripts/e2e-server.mjs`; adapter-node defaults to 512K). `/login` is open to anyone, so it reads its body through `limitedFormData`.

### Auth

Stateless: the session cookie is `<expiry>.<hmac>`, so logins survive restarts. The signing secret comes from `LINKIFY_SECRET` or is generated once into the `settings` table; a scrypt key of `LINKIFY_PASSWORD` (salted with the secret, derived once and cached) is part of the signed data, so changing the password logs everyone out. Never put the password through a fast hash: CodeQL flags it, and a leaked secret plus a cookie would make it brute-forceable. `LINKIFY_PASSWORD` unset means **no auth at all** (warned at boot, deliberate for trusted networks). The gate is `hooks.server.ts`: it sets `locals.authed`, allows `/login` and `/health`, redirects unauthenticated page GETs, and 401s every non-GET and everything under `/api` — form actions are covered by that single check, not per-action.

`redirectTo` after login goes through `safeRedirectTarget`, which parses it like a browser would. A prefix check is not enough: `/\evil.com` is protocol-relative to a browser.

Cookie `secure` follows the request protocol, not `NODE_ENV`, because homelab installs are commonly plain HTTP on the LAN.

### Client

- Mutations go through **form actions on `/` with `use:enhance`**, so the app works without JS. `fetch('?/action')` (with `accept: application/json`, so SvelteKit skips rendering the page) is used only for reordering, followed by `invalidateAll()`. After a successful action, dialogs call enhance's `update()`, which already invalidates.
- **A dialog form has exactly one submit button: Save.** Enter submits through the form's *first* submit button in DOM order, so a Delete or "Reload icon" button inside the form turned Enter into delete. Side and destructive actions live in their own hidden `<form>` and are reached with `<button form="…">`. Deletes take a second click ("Really delete?").
- `+page.svelte` sections and the dialogs have accessible names (`aria-labelledby`); the Playwright tests locate everything by role and name, so keep them.
- `src/lib/stores/ui.svelte.ts` is a single `$state` class instance (`ui`) for edit mode, search query, tag filter, theme, `hits`/`hitIndex` (search results in display order; the layout's key handler moves the selection with ↑/↓ and opens `topHit` on Enter) **and the open state of every dialog** — the add menu lives in the header (layout) while the dialogs are rendered by the dashboard (page), so that state has to be shared. Click counts are fired with `navigator.sendBeacon` to `/api/click` so opening a link is never delayed.
- Three layouts share one markup path in `+page.svelte`: `comfortable` (icon above name), `compact` (one-line tiles) and `columns` (a card per top-level category, links as rows). The column view is not CSS multi-column (that filled column by column and re-balanced on every height change, so cards jumped during a drag): `#lib/columns.ts` computes how many 20–30rem columns fit the measured width and packs the cards into the shortest column by a weight taken from the *saved* links, so a drag preview never moves a card to another column. The fitting count is kept in the `linkify-columns` cookie so the server renders the same board. In this layout the header and main widen to `max-w-[112rem]` (`wide` from the root layout load). `LinkTile`'s `variant` follows the layout. "Frequently used" shows whole rows only: a `ResizeObserver` counts the grid's columns and the list is cut to columns × rows.
- **One edit mode** (`ui.editMode`, the header's Edit/Done button, Esc leaves it) is the only way to change anything: adding (a "+ Link" tile per category, "+ Category" below them, "Manage tags" and "Import & export" in the edit strip), editing (pencils, and a click on a tile edits instead of opening) and arranging (drag, category ↑/↓). Outside it the page is a launcher with no hover controls. Every control in the mode is visible without hover; the link move buttons show on keyboard focus (`:focus-visible`, not focus-within: a mouse click focuses the tile, and buttons appearing under the pointer would swallow the click) and always on touch screens (`@media (hover: none)`), where they sit inside the tile. Don't bring back hover-only affordances or a second mode.
- Drag & drop in `+page.svelte` keeps a `working` copy of the link list for optimistic preview, then persists only the categories whose order actually changed. The whole grid accepts the drop (the dragged tile sits under the cursor after the preview moved it); a drag that ends with `dropEffect === 'none'` (Esc, or released outside a grid) is discarded, and `drop` is always `preventDefault`ed or Firefox navigates to the link. Keyboard `←/→` nudge buttons are the accessible equivalent — keep both working.
- Tailwind v4 is configured **CSS-first in `src/app.css`** (`@theme` brand palette, `@custom-variant dark`, `@utility tile-grid` / `tile-grid-compact`). There is no `tailwind.config.js`. Dark mode is a `.dark` class set pre-paint by the inline script in `app.html`.

### Language

The UI is English by default and German with `LINKIFY_LANG=de`. Every UI string and user-facing error message lives in `src/lib/i18n/en.ts` (which defines the `Messages` type) and `de.ts`; strings that take a value are functions. Code, comments, and commit messages are English.

The language is fixed per instance, so there is no reactivity: `#lib/i18n/index.ts` exports `t` as a live binding that `setLocale()` swaps. The server sets it in `hooks.server.ts` from the env (and fills `%linkify.lang%` in `app.html`), the root layout sets it in the browser from `data.lang` before any child renders. Consequences: never read `t` at module scope (a constant built at import time stays English), and sort names with `compareNames` rather than a hard-coded locale. Vitest runs in English; a test that needs German calls `setLocale('de')` and resets it. Playwright runs a second server with `LINKIFY_LANG=de` on port 4174 for `tests/e2e/i18n.spec.ts`; every other spec selects by the English names.

### Environment variables

Declared in `src/env.ts` (`defineEnvVars`, all optional and read at startup, never inlined) and read via `import * as env from '$app/env/private'`, so a single image works everywhere. Add new variables there. `ORIGIN` must match the URL the app is actually opened with or every POST fails with "Cross-site POST form submissions are forbidden" — the most common deployment issue. See `.env.example` and the README table for the rest.

### Tests

- **Vitest** files sit next to the code as `*.test.ts` (route tests use names without the `+`, e.g. `src/routes/page.server.test.ts`). `vite.config.ts` gives every file its own process and `LINKIFY_DB=:memory:`; `src/test/setup.ts` mocks `$app/env/private` with getters over the live `process.env`, because SvelteKit reads the values once at startup and `vi.stubEnv` would not reach it. Helpers in `src/test/helpers.ts`: `resetDb()`, `mockFetch({ url: Response | Error })` (unknown URLs 404), `redirected()`, `networkError(code)`. Actions are called directly with a fake `RequestEvent`; `fail()` results are checked with `isFailure`, `redirect()`/`error()` with `thrown()`.
- **Playwright** lives in `tests/e2e/` (`*.spec.ts`). `scripts/e2e-server.mjs` starts `build/` on port 4173 with a fresh database in `.e2e/db/`; a setup project logs in once and shares the session. All tests share that database and run on one worker, so create data with `unique()` names instead of assuming an empty dashboard. Links point at the app itself (`SELF_URL`) so favicon lookups work offline. `@playwright/test` is pinned to the version whose Chromium is preinstalled in the dev container.
