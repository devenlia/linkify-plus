/**
 * Reads and replaces the whole content of the instance, for backups. The
 * `settings` table is left out on purpose: it holds the session secret, which
 * must never end up in a file that gets downloaded and passed around.
 */
import type { SortMode } from '#lib/types.ts';
import { listCategories } from './categories';
import { upsertIcon } from './icons';
import { db, tx } from './index';
import { createTag, listTags, setLinkTags, tagsByLink } from './tags';

export type ContentCategory = {
	/** Only connects parents and links inside one backup; a restore assigns new ids. */
	id: number;
	name: string;
	icon: string | null;
	parentId: number | null;
	sortMode: SortMode;
	createdAt: number;
};

export type ContentLink = {
	categoryId: number | null;
	name: string;
	url: string;
	description: string | null;
	iconOverride: string | null;
	clickCount: number;
	lastOpenedAt: number | null;
	createdAt: number;
	updatedAt: number;
	tags: string[];
};

export type ContentIcon = { origin: string; hash: string; mime: string; data: Uint8Array };

/** Everything a user has entered. Categories and links are in their manual order. */
export type Content = {
	categories: ContentCategory[];
	tags: { name: string; color: string }[];
	links: ContentLink[];
	/** Cached favicons, so a restore needs no network. */
	icons: ContentIcon[];
};

export function readContent(): Content {
	const created = new Map(
		(db.prepare('SELECT id, created_at FROM categories').all() as { id: number; created_at: number }[]).map(
			(row) => [row.id, row.created_at]
		)
	);
	const tags = tagsByLink();
	const links = db
		.prepare(
			`SELECT id, category_id, name, url, description, icon_override, click_count,
			        last_opened_at, created_at, updated_at
			 FROM links ORDER BY sort_index, id`
		)
		.all() as {
		id: number;
		category_id: number | null;
		name: string;
		url: string;
		description: string | null;
		icon_override: string | null;
		click_count: number;
		last_opened_at: number | null;
		created_at: number;
		updated_at: number;
	}[];

	return {
		categories: listCategories().map(({ id, name, icon, parentId, sortMode }) => ({
			id,
			name,
			icon,
			parentId,
			sortMode,
			createdAt: created.get(id) ?? 0
		})),
		tags: listTags().map(({ name, color }) => ({ name, color })),
		links: links.map((row) => ({
			categoryId: row.category_id,
			name: row.name,
			url: row.url,
			description: row.description,
			iconOverride: row.icon_override,
			clickCount: row.click_count,
			lastOpenedAt: row.last_opened_at,
			createdAt: row.created_at,
			updatedAt: row.updated_at,
			tags: tags.get(row.id) ?? []
		})),
		// Icons of deleted links stay in the cache but have no place in a backup.
		icons: db
			.prepare(
				`SELECT origin, hash, mime, data FROM icons
				 WHERE data IS NOT NULL AND id IN (SELECT icon_id FROM links) ORDER BY origin`
			)
			.all() as ContentIcon[]
	};
}

/** Next free id. Ids are not reused, so a stale tab cannot edit an unrelated row. */
function nextId(table: 'categories' | 'links'): number {
	return (db.prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS id FROM ${table}`).get() as { id: number }).id;
}

/**
 * Swaps the whole content for `content`, or changes nothing if any of it is
 * refused. Returns the links that ended up without a cached favicon.
 */
export function replaceContent(content: Content): { id: number; url: string }[] {
	return tx(() => {
		let categoryId = nextId('categories');
		let linkId = nextId('links');
		db.exec('DELETE FROM links; DELETE FROM categories; DELETE FROM tags;');

		for (const tag of content.tags) createTag(tag.name, tag.color);
		for (const { origin, ...icon } of content.icons) upsertIcon(origin, icon);

		const positions = new Map<string, number>();
		const nextPosition = (group: string) => {
			const position = positions.get(group) ?? 0;
			positions.set(group, position + 1);
			return position;
		};

		const newIds = new Map<number, number>();
		for (const { id } of content.categories) newIds.set(id, categoryId++);
		const idOf = (id: number | null) => (id === null ? null : (newIds.get(id) ?? null));

		const insertCategory = db.prepare(
			`INSERT INTO categories (id, name, icon, parent_id, sort_mode, sort_index, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		);
		// Parents first, or the foreign key refuses their children.
		const parentsFirst = content.categories.toSorted(
			(a, b) => Number(a.parentId !== null) - Number(b.parentId !== null)
		);
		for (const category of parentsFirst) {
			insertCategory.run(
				newIds.get(category.id)!,
				category.name,
				category.icon,
				idOf(category.parentId),
				category.sortMode,
				nextPosition(`category ${category.parentId}`),
				category.createdAt
			);
		}

		const findIcon = db.prepare('SELECT id FROM icons WHERE origin = ? AND hash IS NOT NULL');
		const insertLink = db.prepare(
			`INSERT INTO links (id, category_id, name, url, description, icon_id, icon_override, sort_index,
			                    click_count, last_opened_at, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		);
		const withoutIcon: { id: number; url: string }[] = [];
		for (const link of content.links) {
			const id = linkId++;
			const icon = findIcon.get(new URL(link.url).origin) as { id: number } | undefined;
			insertLink.run(
				id,
				idOf(link.categoryId),
				link.name,
				link.url,
				link.description,
				icon?.id ?? null,
				link.iconOverride,
				nextPosition(`link ${link.categoryId}`),
				link.clickCount,
				link.lastOpenedAt,
				link.createdAt,
				link.updatedAt
			);
			setLinkTags(id, link.tags);
			if (!icon) withoutIcon.push({ id, url: link.url });
		}
		return withoutIcon;
	});
}
