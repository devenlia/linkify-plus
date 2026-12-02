# Linkify+

[![Docker](https://github.com/Devenlia/linkify-plus/actions/workflows/docker.yml/badge.svg)](https://github.com/Devenlia/linkify-plus/actions/workflows/docker.yml)
[![Docker Pulls](https://img.shields.io/docker/pulls/devenlia/linkify-plus)](https://hub.docker.com/r/devenlia/linkify-plus)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A small self-hosted start page for the tools and sites you use every day.
Links live as tiles grouped into categories, favicons are fetched and cached
automatically, and search is a keystroke away.

Runs as a **single container** with a **single SQLite file** — no external
database, no native modules, no build toolchain in the image.

Released by **Jannis Machowetz - Devenlia IT & Software** under the MIT license.

## Features

- Tile dashboard grouped by category, with a dedicated reorder mode for drag & drop
- Automatic favicon and page-title lookup, cached per origin inside the database
- Three ways to give a link an icon: fetch the site's favicon, pick a symbol from the bundled Lucide set, or pick the actual service logo from 2,300 bundled logos — plus a field for your own image URL
- 5,500 bundled category icons — Lucide plus the Simple Icons brand set, searchable in German and English
- Every icon and logo ships with the image, so nothing is fetched from a CDN at runtime
- Colour-coded tags with a management dialog, and instant search (press <kbd>/</kbd>, <kbd>Esc</kbd> clears)
- "Frequently used" section driven by a click counter
- One password for the whole app, dark mode, works without JavaScript

## Running it

```sh
docker run -d \
  -p 3000:3000 \
  -v linkify-data:/data \
  -e LINKIFY_PASSWORD=your-password \
  -e ORIGIN=http://your-host:3000 \
  --name linkify-plus \
  devenlia/linkify-plus:latest
```

Or use the included `docker-compose.yml`:

```sh
echo "LINKIFY_PASSWORD=your-password" > .env
echo "ORIGIN=http://your-host:3000" >> .env
docker compose up -d
```

### Image tags

Published to [Docker Hub](https://hub.docker.com/r/devenlia/linkify-plus) for
`linux/amd64` and `linux/arm64`, so a Raspberry Pi works as well as a NUC.

| Tag | Points at |
| --- | --- |
| `latest` | The newest stable release. Pre-releases never move it. |
| `1.2.3`, `1.2` | A specific release, from its `v1.2.3` tag. |
| `sha-abc1234` | One specific commit, for pinning or rollback. |

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `LINKIFY_PASSWORD` | – | Password for the login screen. **If unset the app is open to everyone** and logs a warning on startup. |
| `ORIGIN` | – | The URL you actually open Linkify+ with. Required behind a reverse proxy, otherwise every form submission fails with `Cross-site POST form submissions are forbidden`. |
| `LINKIFY_DB` | `/data/linkify.db` | Path to the SQLite file. |
| `LINKIFY_SECRET` | generated | Signs the session cookie. Generated once and stored in the database when unset, so logins survive restarts either way. Changing `LINKIFY_PASSWORD` or `LINKIFY_SECRET` logs out every session. |
| `ADDRESS_HEADER` / `XFF_DEPTH` | – | Behind a reverse proxy, set to `X-Forwarded-For` / `1` so the login throttle sees client addresses rather than the proxy's. |
| `LINKIFY_INSECURE_TLS` | – | Set to `1` to fetch favicons from hosts with self-signed certificates — the common case for internal services. Disables certificate validation for all outbound requests, which in this app means favicon lookups and nothing else. |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Listen address. |

### Backups

Everything — links, categories, tags and the cached favicon images — lives in
the single file under `/data`. Copying it is a complete backup. Stop the
container first, or checkpoint the write-ahead log, so no changes are left
behind in `linkify.db-wal`:

```sh
docker exec linkify-plus node -e "new (require('node:sqlite').DatabaseSync)('/data/linkify.db').exec('PRAGMA wal_checkpoint(TRUNCATE)')"
```

## Development

Requires **Node 24 or newer** (`node:sqlite` is built into the runtime) and pnpm.

```sh
pnpm install
LINKIFY_PASSWORD=dev pnpm dev
```

The database is created at `./data/linkify.db` on first start and migrated
automatically. Schema changes go into `src/lib/server/db/migrations/` as
numbered `.sql` files; the runner applies anything newer than `PRAGMA
user_version` inside a transaction.

```sh
pnpm check      # svelte-check + TypeScript
pnpm test       # unit and integration tests (Vitest)
pnpm test:e2e   # builds, then runs the browser tests (Playwright)
pnpm build      # production build into build/
pnpm start      # run the production build
```

### Tests

- **Vitest** (`src/**/*.test.ts`, next to the code) covers the server: database
  layer, migrations, auth, favicon parsing and caching, the form actions and the
  API routes. Every test file gets its own in-memory database, and `fetch` is
  mocked, so the suite needs no network and runs in a couple of seconds.
- **Playwright** (`tests/e2e/`) drives the production build in Chromium against
  a throwaway database under `.e2e/`. Links in these tests point at the app
  itself, so favicon lookups work offline as well. The first run on a new
  machine needs the browser: `pnpm exec playwright install chromium`.

CI runs `pnpm check`, `pnpm test`, `pnpm build` and the Playwright suite.

## Releasing

Pushes to `main` and pull requests run the type check, both test suites and the
build. Nothing is
published from `main` itself — an image reaches Docker Hub only when a **GitHub
release is published**:

```sh
git tag v1.2.3
git push origin v1.2.3
gh release create v1.2.3 --generate-notes
```

The workflow then re-runs the checks against the tagged commit and pushes
`1.2.3`, `1.2` and `sha-<commit>`, plus `latest` unless the release is marked as
a pre-release. Running the Docker workflow manually from the Actions tab
publishes only a `sha-` tag, which is the safe way to test the pipeline without
cutting a release.

The workflows live in `.github/workflows/`. Publishing needs two repository
secrets:

| Secret | Value |
| --- | --- |
| `DOCKERHUB_USERNAME` | Docker Hub account with push access to the image. |
| `DOCKERHUB_TOKEN` | A Docker Hub **access token**, not the account password. |

Forks publishing to their own namespace can set a repository **variable**
`DOCKERHUB_IMAGE` (e.g. `yourname/linkify-plus`) instead of editing the
workflow.

## Favicons don't load

The link dialog says why. Enter the URL, leave the field, and the reason appears
under it:

| Message | Fix |
| --- | --- |
| Certificate not trusted | Self-signed or expired certificate. Set `LINKIFY_INSECURE_TLS=1` and restart. |
| Hostname cannot be resolved | The container has different DNS than your desktop. Use an IP, or give the container access to your local resolver. |
| Connection refused | Wrong port, or the service is not running. |
| The page answered with an error | The service requires a login before it serves anything. Pick a symbol or logo instead (icon mode "Symbol" or "Logo"). |
| No usable favicon | The site is reachable but ships no icon. Pick a symbol or logo, or paste an image URL under "Logo". |

A failed lookup is remembered for 24 hours so a broken host is not re-fetched on
every save. Two things override that: the **"Icon neu laden"** button in the link
dialog, and enabling `LINKIFY_INSECURE_TLS` — a certificate failure recorded
before the switch was flipped is retried on the next attempt.

## Notes

Linkify+ deliberately fetches favicons from private network addresses — that is
the point of a homelab dashboard. Only someone who already knows the password
can add links, so no address filtering is applied to those requests.

Favicon lookups fail often enough on segmented networks — where outbound
traffic from the container is filtered — that they cannot be the only way to
give a link an icon. That is what the bundled symbol and logo libraries are
for: they need no network at all. `pnpm logos:sync` re-vendors the logo set
from [dashboard-icons](https://github.com/homarr-labs/dashboard-icons); its
output under `static/logos/` is committed, so builds stay offline.

The interface is in German; code, comments and commit messages are in English.

## Contributing

Issues and pull requests are welcome. Please run `pnpm check` and `pnpm test`
(and `pnpm test:e2e` for UI changes) before opening a PR — CI runs the same. For anything larger than a bug fix, open an
issue first so the direction can be agreed on.

## License

[MIT](LICENSE) © Jannis Machowetz - Devenlia IT & Software
