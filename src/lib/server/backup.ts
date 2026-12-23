import { t } from '#lib/i18n/index.ts';
import { isSortMode, tagColor } from '#lib/types.ts';
import { now } from './db/index';
import { readContent, type Content } from './db/transfer';
import { iconHash, normalizeUrl, sniffImage } from './favicon';
import { knownIconOverride } from './logos';

const APP = 'linkify-plus';
/**
 * Version of the file format, not of the app. Raise it only when an older
 * release could no longer restore the file; new optional fields do not count.
 */
const FORMAT = 1;

export type Backup = Content & { exportedAt: string | null };

/** The backup file: everything on the dashboard, but neither password nor session secret. */
export function createBackup(): string {
	const { icons, ...content } = readContent();
	return JSON.stringify(
		{
			app: APP,
			format: FORMAT,
			exportedAt: new Date().toISOString(),
			...content,
			// The hash is derived from the bytes, so a restore computes it again.
			icons: icons.map(({ origin, mime, data }) => ({
				origin,
				mime,
				data: Buffer.from(data).toString('base64')
			}))
		},
		null,
		'\t'
	);
}

/** Names the entry that is wrong, since these files can be edited by hand. */
class Damaged extends Error {}

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

function list(raw: Raw, key: string): { entry: Raw; at: string }[] {
	const value = raw[key];
	if (!Array.isArray(value)) throw new Damaged(key);
	return value.map((entry: unknown, index) => {
		const at = `${key}[${index}]`;
		if (!isObject(entry)) throw new Damaged(at);
		return { entry, at };
	});
}

function requiredText(entry: Raw, key: string, at: string, max: number): string {
	const value = entry[key];
	if (typeof value !== 'string' || !value.trim()) throw new Damaged(`${at}.${key}`);
	return value.trim().slice(0, max);
}

const optionalText = (value: unknown, max: number): string | null =>
	typeof value === 'string' ? value.trim().slice(0, max) || null : null;

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

/**
 * Checks a backup completely before anything is replaced. Whatever would lose
 * or misplace data is refused; cosmetic values fall back like they do in the
 * forms. Nothing in the file is trusted: URLs and icons end up in the page.
 */
export function parseBackup(text: string): Backup | { error: string } {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return { error: t.transfer.unreadable };
	}
	if (!isObject(raw) || raw.app !== APP || !isCount(raw.format)) return { error: t.transfer.unknownFile };
	if (raw.format > FORMAT) return { error: t.transfer.newerBackup };

	try {
		return parseContent(raw);
	} catch (error) {
		if (error instanceof Damaged) return { error: t.transfer.damaged(error.message) };
		throw error;
	}
}

function parseContent(raw: Raw): Backup {
	const timestamp = now();

	const categories = list(raw, 'categories').map(({ entry, at }) => {
		if (!isCount(entry.id)) throw new Damaged(`${at}.id`);
		const parentId = entry.parentId ?? null;
		if (parentId !== null && !isCount(parentId)) throw new Damaged(`${at}.parentId`);
		return {
			id: entry.id,
			name: requiredText(entry, 'name', at, 60),
			icon: optionalText(entry.icon, 64),
			parentId,
			sortMode: isSortMode(entry.sortMode) ? entry.sortMode : ('manual' as const),
			createdAt: isCount(entry.createdAt) ? entry.createdAt : timestamp
		};
	});
	const byId = new Map<number, (typeof categories)[number]>();
	categories.forEach((category, index) => {
		if (byId.has(category.id)) throw new Damaged(`categories[${index}].id`);
		byId.set(category.id, category);
	});
	categories.forEach(({ parentId }, index) => {
		// A parent has to exist, and at the top level.
		if (parentId !== null && byId.get(parentId)?.parentId !== null) {
			throw new Damaged(`categories[${index}].parentId`);
		}
	});

	const tags = list(raw, 'tags').map(({ entry, at }) => ({
		name: requiredText(entry, 'name', at, 32),
		color:
			typeof entry.color === 'string' && /^#[0-9a-f]{6}$/i.test(entry.color)
				? entry.color.toLowerCase()
				: tagColor(null)
	}));

	const links = list(raw, 'links').map(({ entry, at }) => {
		const url = typeof entry.url === 'string' ? normalizeUrl(entry.url) : null;
		if (!url) throw new Damaged(`${at}.url`);
		const categoryId = entry.categoryId ?? null;
		if (categoryId !== null && !(isCount(categoryId) && byId.has(categoryId))) {
			throw new Damaged(`${at}.categoryId`);
		}
		return {
			categoryId,
			name: requiredText(entry, 'name', at, 120),
			url,
			description: optionalText(entry.description, 300),
			iconOverride: knownIconOverride(optionalText(entry.iconOverride, 300)),
			clickCount: isCount(entry.clickCount) ? entry.clickCount : 0,
			lastOpenedAt: isCount(entry.lastOpenedAt) ? entry.lastOpenedAt : null,
			createdAt: isCount(entry.createdAt) ? entry.createdAt : timestamp,
			updatedAt: isCount(entry.updatedAt) ? entry.updatedAt : timestamp,
			tags: Array.isArray(entry.tags)
				? entry.tags.filter((tag): tag is string => typeof tag === 'string')
				: []
		};
	});

	// Only a cache: a missing or broken icon is fetched again instead of
	// costing the user the restore.
	const icons = (Array.isArray(raw.icons) ? raw.icons : []).flatMap((entry: unknown) => {
		if (!isObject(entry) || typeof entry.origin !== 'string' || typeof entry.data !== 'string') return [];
		const data = new Uint8Array(Buffer.from(entry.data, 'base64'));
		const mime = sniffImage(data, typeof entry.mime === 'string' ? entry.mime : '');
		if (!data.length || !mime) return [];
		return [{ origin: entry.origin, hash: iconHash(data), mime, data }];
	});

	const exportedAt =
		typeof raw.exportedAt === 'string' && !Number.isNaN(Date.parse(raw.exportedAt))
			? raw.exportedAt
			: null;
	return { exportedAt, categories, tags, links, icons };
}
