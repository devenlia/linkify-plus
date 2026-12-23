# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
While the version is `0.x`, a minor release may contain breaking changes.

## [Unreleased]

### Added

- **Backup and restore in the app.** "Import & export" in edit mode downloads links,
  categories, tags, click counts and cached icons as one JSON file, and restores it
  after showing what it holds. The file contains neither the password nor the session
  secret.
- **Bookmark import.** The same dialog reads the HTML file every browser exports. Folders
  become categories, links that are already there are not selected, and the icons are
  fetched in the background.

### Changed

- The Docker image accepts uploads of up to 32 MB (`BODY_SIZE_LIMIT=32M`). Outside
  Docker, set the variable yourself; the default of 512 KB is too small for most backups.

## [0.4.0] - 2026-12-16

### Added

- In edit mode every top-level category has a **+** that creates a subcategory inside it.
- `LINKIFY_LAYOUT`, `LINKIFY_FREQUENT_ROWS` and `LINKIFY_ICON_PLATES` set the instance's
  default layout, rows of "Frequently used" and icon background.

### Changed

- **Layout, "Frequently used" and the icon background are now chosen per browser** and
  kept in a cookie, instead of applying to the whole instance. The instance default
  comes from the variables above; values saved in the settings dialog before upgrading
  are dropped once.
- The column view is a full-width board: as many columns as fit, filled left to right
  into the shortest column, and no card changes its column while a link is dragged.
  Cards, headings, icons and link text are larger, with more room between links.
- Tiles have more room between them.
- Every button that only shows an icon names what it does when hovered.
- On a phone the search box gets a row of its own below the logo and buttons, and the
  header buttons are larger. The `/` shortcut is shown as a key hint instead of in the
  placeholder, and only on devices with a keyboard.
- Dialogs show that they are saving and confirm a save, creation or deletion with a
  short message at the bottom of the screen.
- Hovering a link shows its full name above the description or URL, so names cut off
  on a tile can still be read.
- Secondary text (counts, hints, empty states) and white text on the accent colour
  meet WCAG AA contrast in light and dark mode. The accent colour is a shade darker.
- The focus ring of a form field sits on its border instead of floating beside it.
- While searching, the result that Enter opens is outlined, and the arrow keys choose
  another one. Screen readers announce the selection.
- One edit mode replaces the add menu, the hover pencils and the separate arrange mode.
  Outside it the dashboard only opens links. The **Edit** button turns it on: every
  link shows its pencil and can be dragged (or moved with buttons on touch screens),
  a click on a link edits it, each category gets edit and move controls and a
  "+ Link" tile, and "+ Category" and "Manage tags" are one click away. Categories
  sorted by name or clicks say so. **Done** or Esc leaves the mode.

### Fixed

- In the compact and column layouts, the tiles under "Frequently used" collapsed to the
  height of their icon, which then touched the tile's edges.
- Focusing a form field on an iPhone no longer zooms the page in.
- A save that failed on the server or never reached it closed the dialog and lost the
  input. The dialog now stays open and says what went wrong.
- A new order that could not be saved snapped back without a word; it is now reported.
- Enter in the search box opened the first match in stored order, which in a category
  sorted by name or clicks was not the first one on screen.

## [0.3.1] - 2026-12-10

### Security

- The session signature uses a scrypt-derived key of `LINKIFY_PASSWORD`
  instead of a plain SHA-256 hash, and the login compares scrypt keys. **Every
  existing session is logged out once after upgrading.**
- The logo sanitiser repeats its passes until nothing changes, also removes
  unquoted event handlers and `javascript:` links, and drops any logo that
  still looks active afterwards. A test checks every vendored logo. None of the
  shipped logos was affected.
- The Docker workflow runs with a read-only `GITHUB_TOKEN`.

## [0.3.0] - 2026-12-10

### Added

- English user interface, now the default. Set `LINKIFY_LANG=de` to keep the
  German one. All labels, dialogs and error messages are translated, and the
  page declares the matching `lang`.
- Subcategories: a category can sit inside another one, one level deep. Each
  category chooses how its links are sorted: manually, by name, or by use.
- Settings dialog with three layouts (Tiles, Compact, Columns), one or two
  rows of "Frequently used" or none, and the icon background option.
- Logos with light and dark variants switch with the theme, and other icons get
  a contrasting plate when they would vanish against the tile.
- Contributing guide, code of conduct, security policy, issue and pull request
  templates, and Dependabot updates for dependencies, GitHub Actions and the
  Docker base image.

### Changed

- **The interface is English unless `LINKIFY_LANG=de` is set.** Existing
  installs that want to stay German need that variable after upgrading.
- Sorting links by name follows the rules of the configured language.
- The compact layout with one-line tiles is the new default. The previous look
  is still available as "Tiles" in the settings.
- A database migration adds subcategories and per-category sorting on the
  first start. It only adds columns, but back up `data/` before upgrading.

### Security

- Upgrade to SvelteKit 3.5 and adapter-node 6, which fixes the advisories in
  SvelteKit, adapter-node and the bundled `devalue` and `cookie` (among them
  GHSA-rqp5-r3wg-vg35, GHSA-mw6w-2fmv-pvw3 and GHSA-rqw3-x7hx-mm3p).
- Upgrade Vite to 8.4 and pin `source-map-js` to a fixed release; both are
  build tooling and never shipped in the image.

## [0.2.0] - 2026-12-03

### Fixed

- Pressing Enter in the category or link dialog deleted the category or link,
  or reloaded the icon. Delete and "Icon neu laden" now submit their own forms,
  and deleting takes a second click.
- "Icon neu laden" closed the dialog and threw away the edit in progress.
- A drag cancelled with Esc or dropped outside a grid was saved anyway, and
  Firefox navigated to the link on drop.
- Creating a tag whose name already existed in another case silently
  recoloured the existing tag.
- Saving a link that was deleted in another tab, or into a deleted category,
  failed with a server error.
- Relative favicon paths resolved against the original URL instead of the
  redirect target, and `mask-icon` won over real icons.
- The second link to an already known host never got its page title.
- A forced icon reload while the host was down discarded a working icon.
- Searching listed every non-matching category as empty.

### Security

- Fixed an open redirect after login through `redirectTo=/\evil.com`.
- `/icons/<hash>` now serves third-party images with a sandboxing
  Content-Security-Policy and `nosniff`, so a scripted SVG cannot run when the
  icon is opened directly.
- Changing `LINKIFY_PASSWORD` now invalidates existing sessions.
- Unauthenticated `/api` requests get a 401 instead of the login page.

### Added

- Vitest and Playwright test suites, run in CI on every pull request and before
  every Docker release.
- Accessible names for dialogs and sections.

## [0.1.1] - 2026-08-23

### Added

- About 5,500 bundled category icons (Lucide and Simple Icons), searchable in
  German and English. Existing emoji icons keep working.
- Three ways to give a link an icon: the fetched favicon, a symbol from the
  bundled icon library, or the service's own logo from about 2,300 bundled
  logos. The logo mode also accepts a plain image URL.
- Tags own a colour and are created, renamed, recoloured and deleted in their
  own dialog.
- An add menu in the header (link, category, tags).

### Changed

- The edit mode is gone. Links and categories are edited through a pencil that
  appears on hover and keyboard focus; the reorder toggle only enables
  dragging.
- Link tags are picked from the existing tags instead of typed as free text,
  and show as coloured dots on the tiles.
- Source maps are no longer shipped in the Docker image, which halves its size.

### Fixed

- Cancelled edits came back when the same dialog was opened again, and were
  saved with the next change.
- The icon and name fields in the category dialog overlapped.

## [0.1.0] - 2026-08-22

First public release.

### Added

- Tile dashboard with categories, tags, instant search, a "Häufig benutzt"
  section driven by a click counter, and drag and drop ordering.
- Automatic favicon and page title lookup, cached per origin in the database.
  When a lookup fails, the link dialog explains why, and certificate failures
  are retried as soon as `LINKIFY_INSECURE_TLS` is enabled.
- Single-password login with a stateless signed session cookie that survives
  restarts.
- Single SQLite file through `node:sqlite`, with automatic migrations and no
  native modules.
- Multi-arch Docker image (`linux/amd64`, `linux/arm64`) published to Docker
  Hub on every GitHub release.

[Unreleased]: https://github.com/devenlia/linkify-plus/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/devenlia/linkify-plus/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/devenlia/linkify-plus/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/devenlia/linkify-plus/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/devenlia/linkify-plus/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/devenlia/linkify-plus/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/devenlia/linkify-plus/releases/tag/v0.1.0
