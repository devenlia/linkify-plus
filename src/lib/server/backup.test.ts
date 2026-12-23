import { beforeEach, describe, expect, it } from 'vitest';
import { PNG, resetDb } from '../../test/helpers';
import { createBackup, parseBackup, type Backup } from './backup';
import { createCategory, listCategories } from './db/categories';
import { findIconByOrigin, getIconBlob, upsertIcon } from './db/icons';
import { db } from './db/index';
import { createLink, listLinks, registerClick, reorderLinks, setLinkIcon } from './db/links';
import { getSetting, setSetting } from './db/settings';
import { createTag, listTags } from './db/tags';
import { readContent, replaceContent } from './db/transfer';
import { iconHash } from './favicon';

beforeEach(resetDb);

const link = (name: string, categoryId: number | null = null, tags: string[] = []) =>
	createLink({
		name,
		url: `https://${name.toLowerCase()}.lan/`,
		categoryId,
		description: `About ${name}`,
		iconOverride: null,
		tags
	});

/** A dashboard that uses every feature. */
function fill() {
	const media = createCategory('Media', 'lucide:tv');
	const music = createCategory({ name: 'Music', icon: null, parentId: media, sortMode: 'name' });
	createTag('Ops', '#ef4444');
	createTag('unused', '#22c55e');
	const plex = link('Plex', media, ['Ops']);
	const jellyfin = link('Jellyfin', media);
	link('Navidrome', music);
	link('Loose');
	reorderLinks(media, [jellyfin, plex]);
	registerClick(plex);
	setLinkIcon(plex, upsertIcon('https://plex.lan', { hash: iconHash(PNG), mime: 'image/png', data: PNG }));
}

function parsed(text: string): Backup {
	const backup = parseBackup(text);
	if ('error' in backup) throw new Error(backup.error);
	return backup;
}

const errorOf = (text: string) => {
	const backup = parseBackup(text);
	return 'error' in backup ? backup.error : null;
};

/** The current backup with one thing changed. */
function tampered(change: (raw: any) => void): string {
	const raw = JSON.parse(createBackup());
	change(raw);
	return JSON.stringify(raw);
}

/** Content without the ids, which a restore assigns anew. */
function comparable() {
	const { categories, links, ...rest } = readContent();
	const names = new Map(categories.map((category) => [category.id, category.name]));
	return {
		...rest,
		categories: categories.map(({ id, parentId, ...entry }) => ({ ...entry, parent: names.get(parentId ?? -1) })),
		links: links.map(({ categoryId, ...entry }) => ({ ...entry, category: names.get(categoryId ?? -1) }))
	};
}

describe('a backup', () => {
	it('restores everything into an empty instance', () => {
		fill();
		const before = comparable();
		const file = createBackup();
		resetDb();
		replaceContent(parsed(file));
		expect(comparable()).toEqual(before);
		expect(getIconBlob(iconHash(PNG))?.mime).toBe('image/png');
	});

	it('replaces what is there, without reusing ids', () => {
		fill();
		const file = createBackup();
		const oldIds = listLinks().map((entry) => entry.id);
		link('Later');
		createTag('later', '#22c55e');
		replaceContent(parsed(file));
		expect(listLinks().map((entry) => entry.name)).not.toContain('Later');
		expect(listTags().map((tag) => tag.name)).toEqual(['Ops', 'unused']);
		expect(listLinks().some((entry) => oldIds.includes(entry.id))).toBe(false);
	});

	it('reports the links that still need an icon', () => {
		fill();
		const missing = replaceContent(parsed(createBackup()));
		expect(missing.map((entry) => entry.url).sort()).toEqual([
			'https://jellyfin.lan/',
			'https://loose.lan/',
			'https://navidrome.lan/'
		]);
	});

	it('never contains the session secret, and a restore leaves it alone', () => {
		setSetting('session_secret', 'top-secret');
		fill();
		const file = createBackup();
		expect(file).not.toContain('top-secret');
		replaceContent(parsed(file));
		expect(getSetting('session_secret')).toBe('top-secret');
	});

	it('changes nothing when the database refuses part of it', () => {
		fill();
		const before = comparable();
		const backup = parsed(createBackup());
		backup.links[3].name = null as unknown as string;
		expect(() => replaceContent(backup)).toThrow();
		expect(comparable()).toEqual(before);
		expect(db.isTransaction).toBe(false);
	});
});

describe('parseBackup', () => {
	beforeEach(fill);

	it('refuses other files and newer formats', () => {
		expect(errorOf('{oops')).toMatch(/valid JSON/);
		expect(errorOf('[]')).toMatch(/neither/);
		expect(errorOf('{"app":"other","format":1}')).toMatch(/neither/);
		expect(errorOf(tampered((raw) => (raw.format = 2)))).toMatch(/newer version/);
	});

	it.each<[string, (raw: any) => void]>([
		['links', (raw) => delete raw.links],
		['links[0]', (raw) => (raw.links[0] = null)],
		['links[1].url', (raw) => (raw.links[1].url = 'javascript:alert(1)')],
		['links[0].name', (raw) => (raw.links[0].name = ' ')],
		['links[0].categoryId', (raw) => (raw.links[0].categoryId = 4711)],
		['categories[1].id', (raw) => (raw.categories[1].id = raw.categories[0].id)],
		['categories[1].parentId', (raw) => (raw.categories[1].parentId = 4711)],
		// A category inside itself, and with it any second level of nesting.
		['categories[0].parentId', (raw) => (raw.categories[0].parentId = raw.categories[0].id)]
	])('names the damaged entry %s', (where, change) => {
		expect(errorOf(tampered(change))).toContain(`“${where}”`);
	});

	it('falls back for cosmetic values', () => {
		const backup = parsed(
			tampered((raw) => {
				raw.tags[0].color = 'red;background:url(//evil)';
				raw.categories[0].sortMode = 'bogus';
				raw.links[0].iconOverride = 'logo:does-not-exist';
				raw.links[0].clickCount = -5;
				raw.exportedAt = 'yesterday';
			})
		);
		expect(backup.tags[0].color).toMatch(/^#[0-9a-f]{6}$/);
		expect(backup.categories[0].sortMode).toBe('manual');
		expect(backup.links[0]).toMatchObject({ iconOverride: null, clickCount: 0 });
		expect(backup.exportedAt).toBeNull();
	});

	it('trusts the bytes of an icon, not what the file says about them', () => {
		const base64 = (text: string) => Buffer.from(text).toString('base64');
		const backup = parsed(
			tampered((raw) => {
				raw.icons[0].mime = 'text/html';
				raw.icons.push({ origin: 'https://evil.lan', mime: 'image/png', data: base64('<script>1</script>') });
				raw.icons.push({ origin: 'https://empty.lan' });
			})
		);
		expect(backup.icons).toEqual([
			{ origin: 'https://plex.lan', hash: iconHash(PNG), mime: 'image/png', data: PNG }
		]);
		replaceContent(backup);
		expect(findIconByOrigin('https://evil.lan')).toBeUndefined();
		expect(listCategories()).toHaveLength(2);
	});
});
