<h1 align="center">Linkify+</h1>

<p align="center">
  A small self-hosted start page for the tools and sites you use every day.
</p>

<p align="center">
  <a href="https://github.com/devenlia/linkify-plus/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/devenlia/linkify-plus/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/devenlia/linkify-plus/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/devenlia/linkify-plus?sort=semver"></a>
  <a href="https://hub.docker.com/r/devenlia/linkify-plus"><img alt="Docker Pulls" src="https://img.shields.io/docker/pulls/devenlia/linkify-plus"></a>
  <a href="https://hub.docker.com/r/devenlia/linkify-plus"><img alt="Image size" src="https://img.shields.io/docker/image-size/devenlia/linkify-plus/latest"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/compact-dark.png">
    <img alt="The Linkify+ dashboard in the compact layout: link tiles with service logos, grouped into categories and subcategories, with tag filters and a search field" src="docs/screenshots/compact-light.png" width="860">
  </picture>
</p>

Links live as tiles grouped into categories, favicons are fetched and cached
automatically, and search is a keystroke away. Linkify+ is built for the
homelab: it runs as a **single container** with a **single SQLite file**, needs
no external database and no internet access at runtime, and works on
`amd64` and `arm64` alike.

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Backups](#backups)
- [Troubleshooting favicons](#favicons-dont-load)
- [Contributing](#contributing)

## Features

- Links as tiles, grouped into categories with **one level of subcategories**
- **Three layouts**: classic tiles, compact one-line tiles, or columns with one card per category
- Per-category sort order: manual (drag & drop or keyboard), by name, or most used
- Automatic favicon and page-title lookup, cached per origin inside the database
- Three ways to give a link an icon: fetch the site's favicon, pick a symbol from the bundled Lucide set, or pick the actual service logo from 2,300 bundled logos — plus a field for your own image URL
- **Icons that stay visible in both themes**: logos with light and dark variants switch with the theme, and any other icon that would vanish against its tile gets a contrasting plate
- 5,500 bundled category icons — Lucide plus the Simple Icons brand set, searchable in German and English
- Every icon and logo ships with the image, so nothing is fetched from a CDN at runtime
- Colour-coded tags with a management dialog, and instant search (press <kbd>/</kbd>, <kbd>Esc</kbd> clears)
- "Frequently used" row driven by a click counter: one row, two rows, or off
- **Backup and restore** as a single file, and **bookmark import** from any browser with a preview
- One password for the whole app, light and dark mode, works without JavaScript
- English or German interface, set with `LINKIFY_LANG`
- Multi-arch Docker image (`linux/amd64`, `linux/arm64`) with a built-in health check

The interface is in English by default and in German with `LINKIFY_LANG=de`.
More translations are welcome, see [Contributing](#contributing).

## Screenshots

The screenshots follow your GitHub theme. Each layout is one click in the
settings, and nothing about your links changes between them.

<table>
  <tr>
    <th width="50%">Compact (default)</th>
    <th width="50%">Columns</th>
  </tr>
  <tr>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/compact-dark.png">
        <img alt="Compact layout: one-line tiles with logo, name and tag dots" src="docs/screenshots/compact-light.png">
      </picture>
    </td>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/columns-dark.png">
        <img alt="Columns layout: one card per category with its subcategories, links listed as rows" src="docs/screenshots/columns-light.png">
      </picture>
    </td>
  </tr>
  <tr>
    <th>Tiles</th>
    <th>Settings</th>
  </tr>
  <tr>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/comfortable-dark.png">
        <img alt="Tiles layout: large tiles with the icon above the name" src="docs/screenshots/comfortable-light.png">
      </picture>
    </td>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/settings-dark.png">
        <img alt="Settings dialog: layout, rows of frequently used links, icon background" src="docs/screenshots/settings-light.png">
      </picture>
    </td>
  </tr>
  <tr>
    <th>Subcategories and sort order</th>
    <th>Light and dark</th>
  </tr>
  <tr>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/category-dialog-dark.png">
        <img alt="Category dialog: icon, name, parent category and link sort order" src="docs/screenshots/category-dialog-light.png">
      </picture>
    </td>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/compact-light.png">
        <img alt="The compact layout in the opposite theme of the one shown above" src="docs/screenshots/compact-dark.png">
      </picture>
    </td>
  </tr>
</table>

### Icon contrast

Plenty of service logos are black artwork that disappears on a dark tile.
Logos that come in a light and a dark variant switch automatically; for
everything else, Linkify+ samples the icon in the browser and puts a
contrasting plate behind it only when it would otherwise vanish. Set
"Icon background" to "Never" to turn that off.

| Icon background: Never | Icon background: Automatic |
| --- | --- |
| ![Dark theme without plates: the black Tasmota and dark purple MQTT logos are barely visible](docs/screenshots/contrast-off.png) | ![Dark theme with plates: Tasmota and MQTT sit on a light plate, the other logos are unchanged](docs/screenshots/contrast-auto.png) |

## Quick start

```sh
docker run -d \
  -p 3000:3000 \
  -v linkify-data:/data \
  -e LINKIFY_PASSWORD=your-password \
  -e ORIGIN=http://your-host:3000 \
  --name linkify-plus \
  devenlia/linkify-plus:latest
```

Or use the included [`docker-compose.yml`](docker-compose.yml):

```sh
curl -O https://raw.githubusercontent.com/devenlia/linkify-plus/main/docker-compose.yml
echo "LINKIFY_PASSWORD=your-password" > .env
echo "ORIGIN=http://your-host:3000" >> .env
docker compose up -d
```

Then open `http://your-host:3000` and log in with the password. `ORIGIN` must
be the exact URL you type into the browser; behind a reverse proxy that is the
proxy's URL, see [Configuration](#configuration).

### Updating

```sh
docker compose pull && docker compose up -d
```

Database migrations run automatically on startup. Check the
[changelog](CHANGELOG.md) before jumping minor versions while Linkify+ is
still at `0.x`, and take a [backup](#backups) first.

### Image tags

Published to [Docker Hub](https://hub.docker.com/r/devenlia/linkify-plus) for
`linux/amd64` and `linux/arm64`, so a Raspberry Pi works as well as a NUC.

| Tag | Points at |
| --- | --- |
| `latest` | The newest stable release. Pre-releases never move it. |
| `1.2.3`, `1.2` | A specific release, from its `v1.2.3` tag. |
| `sha-abc1234` | One specific commit, for pinning or rollback. |

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `LINKIFY_PASSWORD` | – | Password for the login screen. **If unset the app is open to everyone** and logs a warning on startup. |
| `ORIGIN` | – | The URL you actually open Linkify+ with. Required behind a reverse proxy, otherwise every form submission fails with `Cross-site POST form submissions are forbidden`. |
| `LINKIFY_DB` | `/data/linkify.db` | Path to the SQLite file. |
| `LINKIFY_SECRET` | generated | Signs the session cookie. Generated once and stored in the database when unset, so logins survive restarts either way. Changing `LINKIFY_PASSWORD` or `LINKIFY_SECRET` logs out every session. |
| `ADDRESS_HEADER` / `XFF_DEPTH` | – | Behind a reverse proxy, set to `X-Forwarded-For` / `1` so the login throttle sees client addresses rather than the proxy's. |
| `LINKIFY_LANG` | `en` | Language of the interface: `en` or `de`. Region suffixes such as `de-AT` are accepted; anything else falls back to English with a warning in the log. |
| `LINKIFY_LAYOUT` | `compact` | Default layout: `comfortable`, `compact` or `columns`. |
| `LINKIFY_FREQUENT_ROWS` | `1` | Default rows of "Frequently used": `0` (hidden), `1` or `2`. |
| `LINKIFY_ICON_PLATES` | `auto` | Default for the plate behind icons that would vanish against the background: `auto` or `off`. |
| `LINKIFY_INSECURE_TLS` | – | Set to `1` to fetch favicons from hosts with self-signed certificates — the common case for internal services. Disables certificate validation for all outbound requests, which in this app means favicon lookups and nothing else. If your services share an internal CA, mount its certificate and set `NODE_EXTRA_CA_CERTS=/path/to/ca.pem` instead, which keeps validation on. |
| `BODY_SIZE_LIMIT` | `32M` | Largest upload, which limits the size of a backup or bookmark file. Outside the Docker image the default is `512K`, too small for most backups. |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Listen address. |

## Backups

In edit mode, **Import & export** downloads everything on the dashboard as one
JSON file: links, categories, tags, click counts and the cached icons. The same
dialog restores it, on this instance or a new one. Restoring **replaces** what is
there, after showing what the file holds and asking once more. The password, the
session secret and each browser's display settings are not part of the file.

For scheduled backups, copy the SQLite file under `/data`. Stop the container
first, or let SQLite write a consistent copy while it runs:

```sh
docker exec linkify-plus node -e "new (require('node:sqlite').DatabaseSync)('/data/linkify.db').exec(\"VACUUM INTO '/data/backup-$(date +%F).db'\")"
```

To restore such a copy, stop the container, replace `linkify.db` with it, delete
`linkify.db-wal` and `linkify.db-shm` if they exist, and start the container again.
Unlike the JSON file, the copy contains the session secret, so keep it private.

### Importing bookmarks

Export the bookmarks of your browser as an HTML file and pick it in the same
dialog. You choose which links to take; ones that are already on the dashboard
are not selected. Folders become categories and subcategories, deeper folders
are merged into the second level, and icons are fetched in the background.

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
every save. Two things override that: the **"Reload icon"** button in the link
dialog, and enabling `LINKIFY_INSECURE_TLS` — a certificate failure recorded
before the switch was flipped is retried on the next attempt.

## Design notes

Linkify+ deliberately fetches favicons from private network addresses — that is
the point of a homelab dashboard. Only someone who already knows the password
can add links, so no address filtering is applied to those requests.

Favicon lookups fail often enough on segmented networks — where outbound
traffic from the container is filtered — that they cannot be the only way to
give a link an icon. That is what the bundled symbol and logo libraries are
for: they need no network at all. `pnpm logos:sync` re-vendors the logo set
from [dashboard-icons](https://github.com/homarr-labs/dashboard-icons); its
output under `static/logos/` is committed, so builds stay offline.

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md)
explains how to set up a development environment, run the tests and get a
change merged. For anything larger than a bug fix, please open an issue first
so the direction can be agreed on before you spend time on it.

Please report security issues privately, as described in [SECURITY.md](SECURITY.md),
not in a public issue. Everyone taking part is expected to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

Changes between releases are listed in the [changelog](CHANGELOG.md).

## Acknowledgements

Linkify+ ships artwork from these projects, under their own licenses:

| Project | Used for | License |
| --- | --- | --- |
| [Lucide](https://lucide.dev) | Category and link symbols | [ISC](https://github.com/lucide-icons/lucide/blob/main/LICENSE) |
| [Simple Icons](https://simpleicons.org) | Brand icons for categories | [CC0 1.0](https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md) |
| [dashboard-icons](https://github.com/homarr-labs/dashboard-icons) | Service logos under `static/logos/` | [Apache 2.0](https://github.com/homarr-labs/dashboard-icons/blob/main/LICENSE) |

Product names and logos are trademarks of their respective owners. Their use
here does not imply endorsement.

## License

[MIT](LICENSE) © Jannis Machowetz - Devenlia IT & Software
