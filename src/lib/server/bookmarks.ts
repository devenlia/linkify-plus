import type { BookmarkFolder } from '#lib/types.ts';
import { createCategory, listCategories } from './db/categories';
import { tx } from './db/index';
import { insertLink, listLinks } from './db/links';
import { parseTagInput } from './db/tags';
import { decodeEntities, normalizeUrl } from './favicon';

export type Bookmark = {
	name: string;
	url: string;
	description: string | null;
	tags: string[];
	/** Category and subcategory the link goes to; empty means uncategorized. */
	path: string[];
};

// Attribute values are skipped as a whole: they may contain a `>`, and the
// embedded icons are long.
const TAG = /<(\/?)(dl|h3|a|dd)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
const ATTRIBUTE = /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;

function attributes(source: string): Map<string, string> {
	const result = new Map<string, string>();
	for (const [, name, double, single, bare] of source.matchAll(ATTRIBUTE)) {
		result.set(name.toLowerCase(), decodeEntities(double ?? single ?? bare));
	}
	return result;
}

/** Whether this looks like the "Netscape bookmark file" that every browser exports. */
export const isBookmarkFile = (text: string): boolean =>
	/<!doctype netscape-bookmark-file/i.test(text) || (/<dl\b/i.test(text) && /<a\s[^>]*href/i.test(text));

/**
 * Reads a browser's bookmark export. The format is HTML that never closes its
 * `<DT>` and `<DD>`, so it is read as a stream of tags: a folder is an `<H3>`
 * followed by the `<DL>` that holds its content.
 *
 * Categories nest one level deep, so the links of deeper folders go to the
 * second level.
 */
export function parseBookmarks(text: string): { bookmarks: Bookmark[]; skipped: number } {
	const bookmarks: Bookmark[] = [];
	let skipped = 0;
	/** Open folders. `null` is a list that stands for no category of its own. */
	const folders: (string | null)[] = [];
	let nextFolder: string | null = null;
	/** The entry a `<DD>` describes. */
	let last: Bookmark | null = null;

	/** Browsers escape names and descriptions, so the text ends at the next tag, whichever it is. */
	const textAfter = (index: number) => {
		const end = text.indexOf('<', index);
		return decodeEntities(text.slice(index, end === -1 ? undefined : end))
			.replace(/\s+/g, ' ')
			.trim();
	};

	for (const match of text.matchAll(TAG)) {
		const [whole, slash, rawTag, source] = match;
		const tag = rawTag.toLowerCase();
		const after = match.index + whole.length;

		if (tag === 'dl') {
			if (slash) folders.pop();
			else folders.push(nextFolder);
			nextFolder = null;
			last = null;
		} else if (slash) {
			continue;
		} else if (tag === 'h3') {
			const attrs = attributes(source);
			// The browser's own top folders ("Bookmarks bar") say nothing about the links.
			const builtIn = attrs.has('personal_toolbar_folder') || attrs.has('unfiled_bookmarks_folder');
			nextFolder = builtIn ? null : textAfter(after).slice(0, 60) || null;
			last = null;
		} else if (tag === 'a') {
			const attrs = attributes(source);
			last = null;
			// Bookmarklets, `place:` queries, browser pages and local files.
			const href = attrs.get('href')?.trim() ?? '';
			const url = /^https?:\/\//i.test(href) ? normalizeUrl(href) : null;
			if (!url) {
				skipped++;
				continue;
			}
			last = {
				name: textAfter(after).slice(0, 120) || new URL(url).hostname,
				url,
				description: null,
				tags: parseTagInput(attrs.get('tags') ?? ''),
				path: folders.filter((folder) => folder !== null).slice(0, 2)
			};
			bookmarks.push(last);
		} else if (last) {
			last.description = textAfter(after).slice(0, 300) || null;
			last = null;
		}
	}
	return { bookmarks, skipped };
}

/** Two links to the same page, whether or not they agree on https and a final slash. */
function pageKey(url: string): string {
	const { host, pathname, search, hash } = new URL(url);
	return `${host}${pathname.replace(/\/+$/, '')}${search}${hash}`;
}

/**
 * The bookmarks by target category, in file order, each marked if the
 * dashboard or an earlier entry already has it. `index` refers to the parsed list.
 */
export function previewBookmarks(bookmarks: Bookmark[]): BookmarkFolder[] {
	const seen = new Set(listLinks().map((link) => pageKey(link.url)));
	const folders = new Map<string, BookmarkFolder>();
	bookmarks.forEach(({ name, url, path }, index) => {
		const id = JSON.stringify(path);
		let folder = folders.get(id);
		if (!folder) folders.set(id, (folder = { path, entries: [] }));
		const key = pageKey(url);
		folder.entries.push({ index, name, url, duplicate: seen.has(key) });
		seen.add(key);
	});
	return [...folders.values()];
}

/**
 * Adds the bookmarks behind what is already there. Folders become categories;
 * an existing one with the same name is reused. All or nothing.
 */
export function importBookmarks(bookmarks: Bookmark[]): { id: number; url: string }[] {
	return tx(() => {
		const keyOf = (name: string, parentId: number | null) => `${parentId} ${name.toLowerCase()}`;
		const known = new Map<string, number>();
		for (const { id, name, parentId } of listCategories()) {
			const key = keyOf(name, parentId);
			if (!known.has(key)) known.set(key, id);
		}
		const categoryFor = (name: string, parentId: number | null): number => {
			const key = keyOf(name, parentId);
			let id = known.get(key);
			if (id === undefined) {
				id = createCategory({ name, icon: null, parentId, sortMode: 'manual' });
				known.set(key, id);
			}
			return id;
		};

		return bookmarks.map(({ name, url, description, tags, path }) => {
			let categoryId: number | null = null;
			for (const folder of path) categoryId = categoryFor(folder, categoryId);
			// Tags that do not exist yet are dropped, like everywhere outside the tag manager.
			const id = insertLink({ name, url, description, tags, categoryId, iconOverride: null });
			return { id, url };
		});
	});
}
