import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { building } from '$app/environment';
import { env } from '$env/dynamic/private';

/**
 * Migrations are inlined by Vite so they end up in the bundle. Reading them
 * from disk would break in the container, where only `build/` is copied.
 */
const migrations = import.meta.glob('./migrations/*.sql', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

function migrate(database: DatabaseSync): void {
	const { user_version: current } = database.prepare('PRAGMA user_version').get() as {
		user_version: number;
	};

	const pending = Object.entries(migrations)
		.map(([path, sql]) => {
			const version = Number(path.match(/(\d+)_/)?.[1]);
			if (!Number.isInteger(version)) throw new Error(`Migration without version: ${path}`);
			return { version, path, sql };
		})
		.filter(({ version }) => version > current)
		.sort((a, b) => a.version - b.version);

	for (const { version, path, sql } of pending) {
		database.exec('BEGIN');
		try {
			database.exec(sql);
			// PRAGMA does not accept bound parameters; `version` is a validated integer.
			database.exec(`PRAGMA user_version = ${version}`);
			database.exec('COMMIT');
		} catch (error) {
			database.exec('ROLLBACK');
			throw new Error(`Migration ${path} failed`, { cause: error });
		}
		console.log(`[linkify] applied migration ${path}`);
	}
}

function connect(): DatabaseSync {
	const path = env.LINKIFY_DB || './data/linkify.db';
	mkdirSync(dirname(path), { recursive: true });

	const database = new DatabaseSync(path);
	database.exec('PRAGMA journal_mode = WAL');
	database.exec('PRAGMA synchronous = NORMAL');
	database.exec('PRAGMA busy_timeout = 5000');
	migrate(database);
	return database;
}

// Reuse the connection across HMR reloads in dev, and never open one while
// prerendering during `vite build`.
const globalRef = globalThis as typeof globalThis & { __linkifyDb?: DatabaseSync };
export const db: DatabaseSync = building
	? (undefined as unknown as DatabaseSync)
	: (globalRef.__linkifyDb ??= connect());

/** Runs `fn` inside a transaction. `node:sqlite` has no built-in helper. */
export function tx<T>(fn: () => T): T {
	db.exec('BEGIN');
	try {
		const result = fn();
		db.exec('COMMIT');
		return result;
	} catch (error) {
		db.exec('ROLLBACK');
		throw error;
	}
}

export const now = (): number => Math.floor(Date.now() / 1000);
