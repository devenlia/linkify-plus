import { db, now } from './index';

export type IconRecord = {
	id: number;
	origin: string;
	hash: string | null;
	mime: string | null;
	fetchedAt: number;
};

type Row = { id: number; origin: string; hash: string | null; mime: string | null; fetched_at: number };

const toIcon = (row: Row): IconRecord => ({
	id: row.id,
	origin: row.origin,
	hash: row.hash,
	mime: row.mime,
	fetchedAt: row.fetched_at
});

export function findIconByOrigin(origin: string): IconRecord | undefined {
	const row = db
		.prepare('SELECT id, origin, hash, mime, fetched_at FROM icons WHERE origin = ?')
		.get(origin) as Row | undefined;
	return row ? toIcon(row) : undefined;
}

/** Stores the fetched bytes, or a `null` blob to remember a failed attempt. */
export function upsertIcon(
	origin: string,
	icon: { hash: string; mime: string; data: Uint8Array } | null
): number {
	const result = db
		.prepare(
			`INSERT INTO icons (origin, hash, mime, data, fetched_at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT (origin) DO UPDATE
			 SET hash = excluded.hash, mime = excluded.mime, data = excluded.data, fetched_at = excluded.fetched_at
			 RETURNING id`
		)
		.get(origin, icon?.hash ?? null, icon?.mime ?? null, icon?.data ?? null, now()) as {
		id: number;
	};
	return result.id;
}

export function getIconBlob(hash: string): { data: Uint8Array<ArrayBuffer>; mime: string } | undefined {
	const row = db
		.prepare('SELECT data, mime FROM icons WHERE hash = ? AND data IS NOT NULL LIMIT 1')
		.get(hash) as { data: Uint8Array<ArrayBuffer>; mime: string } | undefined;
	return row ? { data: row.data, mime: row.mime } : undefined;
}
