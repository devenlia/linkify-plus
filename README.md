# Linkify+

A small self-hosted start page for the tools and sites you use every day.
Links live as tiles grouped into categories, favicons are fetched and cached
automatically, and search is a keystroke away.

Runs as a **single container** with a **single SQLite file** — no external
database, no native modules, no build toolchain in the image.

## Features

- Tile dashboard grouped by category, with drag & drop ordering
- Automatic favicon and page-title lookup, cached per origin inside the database
- Tags and instant search (press <kbd>/</kbd>, <kbd>Esc</kbd> clears)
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
  linkify-plus
```

Or use the included `docker-compose.yml`:

```sh
echo "LINKIFY_PASSWORD=your-password" > .env
echo "ORIGIN=http://your-host:3000" >> .env
docker compose up -d
```

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `LINKIFY_PASSWORD` | – | Password for the login screen. **If unset the app is open to everyone** and logs a warning on startup. |
| `ORIGIN` | – | The URL you actually open Linkify+ with. Required behind a reverse proxy, otherwise every form submission fails with `Cross-site POST form submissions are forbidden`. |
| `LINKIFY_DB` | `/data/linkify.db` | Path to the SQLite file. |
| `LINKIFY_SECRET` | generated | Signs the session cookie. Generated once and stored in the database when unset, so logins survive restarts either way. |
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
pnpm check    # svelte-check + TypeScript
pnpm build    # production build into build/
pnpm start    # run the production build
```

## Favicons don't load

The link dialog says why. Enter the URL, leave the field, and the reason appears
under it:

| Message | Fix |
| --- | --- |
| Certificate not trusted | Self-signed or expired certificate. Set `LINKIFY_INSECURE_TLS=1` and restart. |
| Hostname cannot be resolved | The container has different DNS than your desktop. Use an IP, or give the container access to your local resolver. |
| Connection refused | Wrong port, or the service is not running. |
| The page answered with an error | The service requires a login before it serves anything. Set an icon by hand under "Mehr". |
| No usable favicon | The site is reachable but ships no icon. Use an emoji or image URL under "Mehr". |

A failed lookup is remembered for 24 hours so a broken host is not re-fetched on
every save. Two things override that: the **"Icon neu laden"** button in the link
dialog, and enabling `LINKIFY_INSECURE_TLS` — a certificate failure recorded
before the switch was flipped is retried on the next attempt.

## Notes

Linkify+ deliberately fetches favicons from private network addresses — that is
the point of a homelab dashboard. Only someone who already knows the password
can add links, so no address filtering is applied to those requests.
