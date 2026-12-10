import { tagColor, type Tag } from '#lib/types.ts';
import { db } from './index';

type Row = { id: number; name: string; color: string | null };

const toTag = (row: Row): Tag => ({
	id: row.id,
	name: row.name,
	// Not random: a fallback that changed on every render would make the tag
	// flicker between colours.
	color: tagColor(row.color)
});

/** Splits the comma separated tag input of the link form into clean names. */
export function parseTagInput(input: string | null | undefined): string[] {
	if (!input) return [];
	const seen = new Map<string, string>();
	for (const raw of input.split(',')) {
		const name = raw.trim().replace(/\s+/g, ' ').slice(0, 32);
		if (name) seen.set(name.toLowerCase(), name);
	}
	return [...seen.values()].slice(0, 12);
}

export function listTags(): Tag[] {
	const rows = db
		.prepare('SELECT id, name, color FROM tags ORDER BY name COLLATE NOCASE')
		.all() as Row[];
	return rows.map(toTag);
}

/** Tag names per link id, for building the dashboard payload in one pass. */
export function tagsByLink(): Map<number, string[]> {
	const rows = db
		.prepare(
			`SELECT lt.link_id, t.name
			 FROM link_tags lt
			 JOIN tags t ON t.id = lt.tag_id
			 ORDER BY t.name COLLATE NOCASE`
		)
		.all() as { link_id: number; name: string }[];

	const map = new Map<number, string[]>();
	for (const row of rows) {
		const list = map.get(row.link_id);
		if (list) list.push(row.name);
		else map.set(row.link_id, [row.name]);
	}
	return map;
}

export function getTag(id: number): Tag | undefined {
	const row = db.prepare('SELECT id, name, color FROM tags WHERE id = ?').get(id) as
		| Row
		| undefined;
	return row ? toTag(row) : undefined;
}

/**
 * Replaces the tags of a link. Caller is responsible for the transaction.
 *
 * Only existing tags are linked — a name that is not in the tags table is
 * dropped rather than created. Tags are created in the tag manager, where they
 * get a colour and can be renamed; letting the link form invent them silently
 * would fill the filter bar with typos.
 *
 * Unused tags are deliberately kept, so a tag does not vanish the moment its
 * last link is edited.
 */
export function setLinkTags(linkId: number, names: string[]): void {
	db.prepare('DELETE FROM link_tags WHERE link_id = ?').run(linkId);

	// tags.name is NOCASE unique, so this matches regardless of casing.
	const find = db.prepare('SELECT id FROM tags WHERE name = ?');
	const linkTag = db.prepare('INSERT OR IGNORE INTO link_tags (link_id, tag_id) VALUES (?, ?)');

	for (const name of names) {
		const row = find.get(name) as { id: number } | undefined;
		if (row) linkTag.run(linkId, row.id);
	}
}

/**
 * Creates a tag, or returns undefined if the name is taken. Tag names are
 * NOCASE unique, so "media" collides with an existing "Media" — and must not
 * quietly recolour it, which is what an upsert would do.
 */
export function createTag(name: string, color: string): Tag | undefined {
	const row = db
		.prepare('INSERT INTO tags (name, color) VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING id')
		.get(name, color) as { id: number } | undefined;
	return row ? { id: row.id, name, color } : undefined;
}

/** Whether another tag already uses this name, ignoring case. */
export function tagNameTaken(name: string, exceptId: number | null = null): boolean {
	const row = db
		.prepare('SELECT id FROM tags WHERE name = ? AND id IS NOT ?')
		.get(name, exceptId) as { id: number } | undefined;
	return Boolean(row);
}

export function updateTag(id: number, name: string, color: string): void {
	db.prepare('UPDATE tags SET name = ?, color = ? WHERE id = ?').run(name, color, id);
}

/** link_tags rows cascade, so the tag disappears from every link at once. */
export function deleteTag(id: number): void {
	db.prepare('DELETE FROM tags WHERE id = ?').run(id);
}
