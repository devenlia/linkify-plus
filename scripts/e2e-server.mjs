/**
 * Starts the production build for the Playwright tests, against a database
 * that is thrown away on every start so runs never depend on each other.
 *
 *   pnpm build && node scripts/e2e-server.mjs
 *
 * Playwright starts this itself (see playwright.config.ts).
 */
import { mkdirSync, rmSync } from 'node:fs';

// One directory per server, so the German instance never sees the other's data.
const dir = new URL(`../.e2e/${process.env.E2E_DB_DIR ?? 'db'}/`, import.meta.url);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

// Same as in the Dockerfile; adapter-node's default of 512K is too small for backups.
process.env.BODY_SIZE_LIMIT = '32M';
process.env.LINKIFY_DB = new URL('linkify.db', dir).pathname;

await import('../build/index.js');
