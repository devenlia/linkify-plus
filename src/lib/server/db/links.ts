import type { Link } from '#lib/types.ts';
import { db, now, tx } from './index';
import { setLinkTags, tagsByLink } from './tags';

type Row = {
	id: number;
	category_id: number | null;
	name: string;
	url: string;
	description: string | null;
	icon_hash: string | null;
	icon_override: string | null;
	sort_index: number;
	click_count: number;
	last_opened_at: number | null;
};

// Never selects icons.data — the blob only ever leaves through /icons/[hash].
const SELECT = `
	SELECT l.id, l.category_id, l.name, l.url, l.description, l.icon_override,
	       l.sort_index, l.click_count, l.last_opened_at, i.hash AS icon_hash
	FROM links l
	LEFT JOIN icons i ON i.id = l.icon_id
`;

const toLink = (row: Row, tags: string[]): Link => ({
	id: row.id,
	categoryId: row.category_id,
	name: row.name,
	url: row.url,
	description: row.description,
	iconHash: row.icon_hash,
	iconOverride: row.icon_override,
	sortIndex: row.sort_index,
	clickCount: row.click_count,
	lastOpenedAt: row.last_opened_at,
	tags
});

export function listLinks(): Link[] {
	const rows = db.prepare(`${SELECT} ORDER BY l.sort_index, l.id`).all() as Row[];
	const tags = tagsByLink();
	return rows.map((row) => toLink(row, tags.get(row.id) ?? []));
}

export function getLink(id: number): Link | undefined {
	const row = db.prepare(`${SELECT} WHERE l.id = ?`).get(id) as Row | undefined;
	if (!row) return undefined;
	return toLink(row, tagsByLink().get(row.id) ?? []);
}

export function linkExists(id: number): boolean {
	return Boolean(db.prepare('SELECT 1 FROM links WHERE id = ?').get(id));
}

export type LinkInput = {
	name: string;
	url: string;
	categoryId: number | null;
	description: string | null;
	iconOverride: string | null;
	tags: string[];
};

export const createLink = (input: LinkInput): number => tx(() => insertLink(input));

/** `createLink` for callers that already run a transaction. */
export function insertLink(input: LinkInput): number {
	const { max } = db
		.prepare('SELECT COALESCE(MAX(sort_index), -1) AS max FROM links WHERE category_id IS ?')
		.get(input.categoryId) as { max: number };

	const timestamp = now();
	const result = db
		.prepare(
			`INSERT INTO links (category_id, name, url, description, icon_override, sort_index, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			input.categoryId,
			input.name,
			input.url,
			input.description,
			input.iconOverride,
			max + 1,
			timestamp,
			timestamp
		);

	const id = Number(result.lastInsertRowid);
	setLinkTags(id, input.tags);
	return id;
}

export function updateLink(id: number, input: LinkInput): void {
	tx(() => {
		db.prepare(
			`UPDATE links
			 SET category_id = ?, name = ?, url = ?, description = ?, icon_override = ?, updated_at = ?
			 WHERE id = ?`
		).run(
			input.categoryId,
			input.name,
			input.url,
			input.description,
			input.iconOverride,
			now(),
			id
		);
		setLinkTags(id, input.tags);
	});
}

export function deleteLink(id: number): void {
	// link_tags cascades; the tags themselves are kept and managed separately.
	db.prepare('DELETE FROM links WHERE id = ?').run(id);
}

export function setLinkIcon(id: number, iconId: number | null): void {
	db.prepare('UPDATE links SET icon_id = ? WHERE id = ?').run(iconId, id);
}

/** Leaves a link alone that got an icon in the meantime, for example by being edited. */
export function setMissingLinkIcon(id: number, iconId: number | null): void {
	db.prepare('UPDATE links SET icon_id = ? WHERE id = ? AND icon_id IS NULL').run(iconId, id);
}

/** Applies a new order and, implicitly, a new category for the moved link. */
export function reorderLinks(categoryId: number | null, orderedIds: number[]): void {
	const stmt = db.prepare('UPDATE links SET category_id = ?, sort_index = ? WHERE id = ?');
	tx(() => orderedIds.forEach((id, index) => stmt.run(categoryId, index, id)));
}

export function registerClick(id: number): void {
	db.prepare('UPDATE links SET click_count = click_count + 1, last_opened_at = ? WHERE id = ?').run(
		now(),
		id
	);
}
