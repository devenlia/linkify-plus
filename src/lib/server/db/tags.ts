import { db } from './index';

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

export function listTags(): string[] {
	const rows = db.prepare('SELECT name FROM tags ORDER BY name COLLATE NOCASE').all() as {
		name: string;
	}[];
	return rows.map((row) => row.name);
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

/** Replaces the tags of a link. Caller is responsible for the transaction. */
export function setLinkTags(linkId: number, names: string[]): void {
	db.prepare('DELETE FROM link_tags WHERE link_id = ?').run(linkId);

	const insertTag = db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)');
	const findTag = db.prepare('SELECT id FROM tags WHERE name = ?');
	const linkTag = db.prepare('INSERT OR IGNORE INTO link_tags (link_id, tag_id) VALUES (?, ?)');

	for (const name of names) {
		insertTag.run(name);
		const row = findTag.get(name) as { id: number } | undefined;
		if (row) linkTag.run(linkId, row.id);
	}

	// Drop tags that no link references any more so the filter bar stays clean.
	db.exec('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM link_tags)');
}
