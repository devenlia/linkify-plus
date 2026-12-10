# Contributing to Linkify+

Thanks for taking the time to help. Bug reports, ideas, translations and code
are all welcome. This document covers how to get a change from your machine
into a release.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
Security issues do **not** belong in public issues, see [SECURITY.md](SECURITY.md).

## Before you start

- **Bugs:** search the [existing issues](https://github.com/devenlia/linkify-plus/issues)
  first, then open one with the bug report form. The version, how you run it
  (Docker, compose, from source) and the steps to reproduce save a lot of
  back-and-forth.
- **Features:** open an issue with the feature request form before writing
  code. Linkify+ is deliberately small; agreeing on the direction first keeps
  you from investing in a pull request that does not fit.
- **Small fixes** (typos, docs, obvious one-liners) can go straight to a pull
  request.

Issues labelled [`good first issue`](https://github.com/devenlia/linkify-plus/labels/good%20first%20issue)
are a good place to start.

## Development setup

Requires **Node 24 or newer** and **pnpm 10**. Node 24 is not optional: the app
uses the built-in `node:sqlite`, which is why it has no runtime dependencies,
and `engine-strict` refuses older versions. With Corepack, the pnpm version
pinned in `package.json` is picked up automatically:

```sh
corepack enable
pnpm install
LINKIFY_PASSWORD=dev pnpm dev
```

The app runs at <http://localhost:5173> and logs in with `dev`. The database is
created at `./data/linkify.db` on first start and migrated automatically.

```sh
pnpm check      # svelte-check + TypeScript
pnpm test       # unit and integration tests (Vitest)
pnpm test:e2e   # builds, then runs the browser tests (Playwright)
pnpm build      # production build into build/
pnpm start      # run the production build
```

To try the container locally, uncomment `build: .` in `docker-compose.yml` and
run `docker compose up -d --build`.

[CLAUDE.md](CLAUDE.md) is the architecture guide: the database layer, how
favicons are fetched and cached, why the icon sets and the logo library are
handled differently, and the auth model. It is worth reading before a larger
change.

## Tests

Every change that fixes a bug should come with a test that fails without the
fix. CI runs `pnpm check`, `pnpm test`, `pnpm build` and the Playwright suite on
every pull request, so run them locally first.

- **Vitest** (`src/**/*.test.ts`, next to the code) covers the server: database
  layer, migrations, auth, favicon parsing and caching, the form actions and the
  API routes. Every test file gets its own in-memory database and `fetch` is
  mocked, so the suite needs no network and runs in a couple of seconds.
  Helpers live in `src/test/helpers.ts`.
- **Playwright** (`tests/e2e/`) drives the production build in Chromium against
  a throwaway database under `.e2e/`. All tests share that database, so create
  data with `unique()` names instead of assuming an empty dashboard. Links in
  these tests point at the app itself, so favicon lookups work offline. The
  first run on a new machine needs the browser:
  `pnpm exec playwright install chromium`.

```sh
pnpm exec vitest run src/lib/server/favicon.test.ts   # a single Vitest file
pnpm exec playwright test categories                  # a single E2E file (needs a fresh build)
pnpm build && pnpm screenshots                      # regenerate the README screenshots (LINKIFY_LANG=de for German)
```

## Conventions

- **Language:** the user interface is available in English and German,
  picked per instance with `LINKIFY_LANG`. Every UI string and user-facing
  error message lives in `src/lib/i18n/en.ts` and `de.ts`; add new text to
  both (the type check refuses a key that exists in only one). Code, comments,
  commit messages and documentation are **English**.
- **Translations:** a new language is a new dictionary next to `de.ts`, typed
  as `Messages`, plus an entry in `LOCALES` in `src/lib/i18n/index.ts`.
- **Database:** schema changes go into `src/lib/server/db/migrations/` as a new
  numbered file (`00N_name.sql`). Never edit a migration that has already been
  released; the runner applies everything above `PRAGMA user_version`.
- **Dependencies:** the production build has zero runtime dependencies and the
  container runs without internet access. A change that adds a runtime
  dependency or loads anything from a CDN needs a very good reason.
- **Works without JavaScript:** mutations are SvelteKit form actions with
  `use:enhance`. Keep new features usable without client-side JS where that is
  reasonable.
- **Accessibility:** sections and dialogs have accessible names, and the E2E
  tests find elements by role and name. Drag and drop has a keyboard
  equivalent; keep both working.
- **Formatting:** match the surrounding code (tabs, single quotes).

## Commits and pull requests

- Branch from `main` and keep a pull request to one topic.
- Write commit messages in the imperative, with a subject line that says what
  the change does for the user ("Keep the dialog open when reloading an
  icon") and a body that explains why, when it is not obvious.
- Fill in the pull request template. Add screenshots for visible UI changes,
  in both light and dark mode.
- Add a line to the `Unreleased` section of [CHANGELOG.md](CHANGELOG.md) for
  anything a user would notice.
- A pull request is merged once CI is green and a maintainer has reviewed
  it.

## Releasing

This section is for maintainers. Linkify+ follows
[Semantic Versioning](https://semver.org/); while the version is `0.x`, a minor
bump may contain breaking changes.

Pushes to `main` and pull requests run the type check, both test suites and the
build. Nothing is published from `main` itself; an image reaches Docker Hub
only when a **GitHub release is published**:

1. Move the `Unreleased` entries in `CHANGELOG.md` under the new version and
   update the compare links at the bottom.
2. Bump `version` in `package.json` and commit both ("Set the version to 1.2.3").
3. Tag and publish:

   ```sh
   git tag v1.2.3
   git push origin v1.2.3
   gh release create v1.2.3 --generate-notes
   ```

The Docker workflow then re-runs the checks against the tagged commit and
pushes `1.2.3`, `1.2` and `sha-<commit>`, plus `latest` unless the release is
marked as a pre-release. The generated release notes are grouped by pull
request label, as configured in `.github/release.yml`. Running the Docker
workflow manually from the Actions tab publishes only a `sha-` tag, which is the
safe way to test the pipeline without cutting a release.

Publishing needs two repository secrets:

| Secret | Value |
| --- | --- |
| `DOCKERHUB_USERNAME` | Docker Hub account with push access to the image. |
| `DOCKERHUB_TOKEN` | A Docker Hub **access token**, not the account password. |

Forks publishing to their own namespace can set a repository **variable**
`DOCKERHUB_IMAGE` (e.g. `yourname/linkify-plus`) instead of editing the
workflow.
