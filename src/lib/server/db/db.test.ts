import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../../test/helpers';
import {
	categoryExists,
	createCategory,
	deleteCategory,
	listCategories,
	reorderCategories,
	updateCategory
} from './categories';
import { findIconByOrigin, getIconBlob, upsertIcon } from './icons';
import { db, tx } from './index';
import {
	createLink,
	deleteLink,
	getLink,
	linkExists,
	listLinks,
	registerClick,
	reorderLinks,
	setLinkIcon,
	updateLink,
	type LinkInput
} from './links';
import { getSetting, getUiSettings, saveUiSettings, setSetting } from './settings';
import {
	createTag,
	deleteTag,
	getTag,
	listTags,
	parseTagInput,
	tagNameTaken,
	tagsByLink,
	updateTag
} from './tags';

const link = (overrides: Partial<LinkInput> = {}): LinkInput => ({
	name: 'Grafana',
	url: 'https://grafana.lan/',
	categoryId: null,
	description: null,
	iconOverride: null,
	tags: [],
	...overrides
});

beforeEach(resetDb);

describe('migrations', () => {
	it('bring a fresh database to the latest version', () => {
		const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
		expect(user_version).toBe(4);
	});

	it('leave foreign keys switched on', () => {
		// The cascades below depend on it; SQLite itself defaults to off.
		const { foreign_keys } = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
		expect(foreign_keys).toBe(1);
	});
});

describe('tx', () => {
	it('rolls back when the callback throws', () => {
		expect(() =>
			tx(() => {
				createCategory('Doomed', null);
				throw new Error('boom');
			})
		).toThrow('boom');
		expect(listCategories()).toEqual([]);
	});
});

describe('categories', () => {
	it('append new categories at the end', () => {
		const a = createCategory('A', null);
		const b = createCategory('B', 'lucide:server');
		expect(listCategories()).toEqual([
			{ id: a, name: 'A', icon: null, sortIndex: 0, parentId: null, sortMode: 'manual' },
			{ id: b, name: 'B', icon: 'lucide:server', sortIndex: 1, parentId: null, sortMode: 'manual' }
		]);
	});

	it('list every parent followed by its own subcategories', () => {
		const a = createCategory('A', null);
		const b = createCategory('B', null);
		createCategory({ name: 'B1', icon: null, parentId: b, sortMode: 'manual' });
		createCategory({ name: 'A1', icon: null, parentId: a, sortMode: 'name' });
		createCategory({ name: 'A2', icon: null, parentId: a, sortMode: 'manual' });
		expect(listCategories().map((category) => category.name)).toEqual(['A', 'A1', 'A2', 'B', 'B1']);
		expect(listCategories()[1]).toMatchObject({ parentId: a, sortMode: 'name', sortIndex: 0 });
	});

	it('append a category moved to another parent at the end of its new siblings', () => {
		const a = createCategory('A', null);
		createCategory({ name: 'A1', icon: null, parentId: a, sortMode: 'manual' });
		const moved = createCategory('B', null);
		updateCategory(moved, { name: 'B', icon: null, parentId: a, sortMode: 'clicks' });
		expect(listCategories().find((category) => category.id === moved)).toMatchObject({
			parentId: a,
			sortIndex: 1,
			sortMode: 'clicks'
		});
	});

	it('promote subcategories when their parent is deleted', () => {
		const a = createCategory('A', null);
		const child = createCategory({ name: 'A1', icon: null, parentId: a, sortMode: 'manual' });
		deleteCategory(a);
		expect(listCategories()).toMatchObject([{ id: child, parentId: null }]);
	});

	it('fall back to manual order for an unknown stored sort mode', () => {
		const id = createCategory('A', null);
		db.prepare("UPDATE categories SET sort_mode = 'bogus' WHERE id = ?").run(id);
		expect(listCategories()[0].sortMode).toBe('manual');
	});

	it('report whether an update hit anything', () => {
		const id = createCategory('A', null);
		expect(updateCategory(id, { name: 'Renamed', icon: '🚀', parentId: null, sortMode: 'manual' })).toBe(true);
		expect(listCategories()[0]).toMatchObject({ name: 'Renamed', icon: '🚀' });
		expect(updateCategory(id + 100, { name: 'Ghost', icon: null, parentId: null, sortMode: 'manual' })).toBe(false);
	});

	it('reorder by the given id list', () => {
		const a = createCategory('A', null);
		const b = createCategory('B', null);
		const c = createCategory('C', null);
		reorderCategories([c, a, b]);
		expect(listCategories().map((category) => category.name)).toEqual(['C', 'A', 'B']);
	});

	it('keep their links when deleted', () => {
		const category = createCategory('Media', null);
		const id = createLink(link({ categoryId: category }));
		deleteCategory(category);
		expect(categoryExists(category)).toBe(false);
		expect(getLink(id)?.categoryId).toBeNull();
	});
});

describe('links', () => {
	it('round-trip every field', () => {
		const category = createCategory('Monitoring', null);
		createTag('ops', '#ef4444');
		const id = createLink(
			link({
				categoryId: category,
				description: 'Dashboards',
				iconOverride: 'lucide:chart-line',
				tags: ['ops']
			})
		);
		expect(getLink(id)).toEqual({
			id,
			categoryId: category,
			name: 'Grafana',
			url: 'https://grafana.lan/',
			description: 'Dashboards',
			iconHash: null,
			iconOverride: 'lucide:chart-line',
			sortIndex: 0,
			clickCount: 0,
			lastOpenedAt: null,
			tags: ['ops']
		});
	});

	it('count sort order per category', () => {
		const category = createCategory('A', null);
		const first = createLink(link({ categoryId: category }));
		const second = createLink(link({ categoryId: category }));
		const loose = createLink(link());
		expect(getLink(first)?.sortIndex).toBe(0);
		expect(getLink(second)?.sortIndex).toBe(1);
		expect(getLink(loose)?.sortIndex).toBe(0);
	});

	it('only attach tags that exist, whatever their casing', () => {
		createTag('Media', '#ef4444');
		const id = createLink(link({ tags: ['media', 'typo'] }));
		expect(getLink(id)?.tags).toEqual(['Media']);
		expect(listTags().map((tag) => tag.name)).toEqual(['Media']);
	});

	it('replace their tags on update', () => {
		createTag('a', '#ef4444');
		createTag('b', '#ef4444');
		const id = createLink(link({ tags: ['a'] }));
		updateLink(id, link({ name: 'Renamed', tags: ['b'] }));
		expect(getLink(id)).toMatchObject({ name: 'Renamed', tags: ['b'] });
	});

	it('leave their tags behind when deleted', () => {
		createTag('ops', '#ef4444');
		const id = createLink(link({ tags: ['ops'] }));
		deleteLink(id);
		expect(linkExists(id)).toBe(false);
		expect(tagsByLink().size).toBe(0);
		expect(listTags()).toHaveLength(1);
	});

	it('move between categories when reordered', () => {
		const a = createCategory('A', null);
		const b = createCategory('B', null);
		const x = createLink(link({ name: 'x', categoryId: a }));
		const y = createLink(link({ name: 'y', categoryId: b }));
		reorderLinks(b, [x, y]);
		expect(getLink(x)).toMatchObject({ categoryId: b, sortIndex: 0 });
		expect(getLink(y)).toMatchObject({ categoryId: b, sortIndex: 1 });
	});

	it('count clicks', () => {
		const id = createLink(link());
		registerClick(id);
		registerClick(id);
		expect(getLink(id)?.clickCount).toBe(2);
		expect(getLink(id)?.lastOpenedAt).toBeGreaterThan(0);
	});

	it('expose the icon hash but never the icon bytes', () => {
		const icon = upsertIcon('https://grafana.lan', {
			hash: 'abc',
			mime: 'image/png',
			data: new Uint8Array([1])
		});
		const id = createLink(link());
		setLinkIcon(id, icon);
		const [listed] = listLinks();
		expect(listed.iconHash).toBe('abc');
		expect(Object.keys(listed)).not.toContain('data');
	});
});

describe('tags', () => {
	it('parse the comma separated form input', () => {
		expect(parseTagInput(' media,  Home  Lab ,media, ,MEDIA')).toEqual(['MEDIA', 'Home Lab']);
		expect(parseTagInput('')).toEqual([]);
		expect(parseTagInput(null)).toEqual([]);
		expect(parseTagInput('x'.repeat(40))).toEqual(['x'.repeat(32)]);
		expect(parseTagInput(Array.from({ length: 20 }, (_, i) => `t${i}`).join(','))).toHaveLength(12);
	});

	it('list alphabetically regardless of case', () => {
		createTag('beta', '#ef4444');
		createTag('Alpha', '#ef4444');
		createTag('gamma', '#ef4444');
		expect(listTags().map((tag) => tag.name)).toEqual(['Alpha', 'beta', 'gamma']);
	});

	it('refuse a name that differs only in case — without recolouring the original', () => {
		const original = createTag('Media', '#ef4444');
		expect(createTag('media', '#3b82f6')).toBeUndefined();
		expect(getTag(original!.id)).toEqual({ id: original!.id, name: 'Media', color: '#ef4444' });
	});

	it('know which names are taken', () => {
		const tag = createTag('Media', '#ef4444')!;
		expect(tagNameTaken('MEDIA')).toBe(true);
		expect(tagNameTaken('media', tag.id)).toBe(false);
		expect(tagNameTaken('other')).toBe(false);
	});

	it('survive without links, and vanish from links when deleted', () => {
		const tag = createTag('ops', '#ef4444')!;
		const id = createLink(link({ tags: ['ops'] }));
		updateTag(tag.id, 'Ops', '#22c55e');
		expect(getLink(id)?.tags).toEqual(['Ops']);

		deleteTag(tag.id);
		expect(getLink(id)?.tags).toEqual([]);
	});

	it('render a missing colour the same way every time', () => {
		db.prepare('INSERT INTO tags (name, color) VALUES (?, NULL)').run('legacy');
		const colors = new Set(Array.from({ length: 20 }, () => listTags()[0].color));
		expect(colors.size).toBe(1);
	});
});

describe('icons', () => {
	it('keep one row per origin', () => {
		const first = upsertIcon('https://a.lan', null, 'dns');
		const second = upsertIcon('https://a.lan', {
			hash: 'h1',
			mime: 'image/png',
			data: new Uint8Array([1, 2])
		});
		expect(second).toBe(first);
		expect(findIconByOrigin('https://a.lan')).toMatchObject({ hash: 'h1', error: null });
	});

	it('serve blobs by hash only when there are bytes', () => {
		upsertIcon('https://a.lan', { hash: 'h1', mime: 'image/png', data: new Uint8Array([7]) });
		upsertIcon('https://b.lan', null, 'dns');
		expect(getIconBlob('h1')).toEqual({ data: new Uint8Array([7]), mime: 'image/png' });
		expect(getIconBlob('missing')).toBeUndefined();
	});
});

describe('settings', () => {
	it('upsert values', () => {
		expect(getSetting('k')).toBeUndefined();
		setSetting('k', 'one');
		setSetting('k', 'two');
		expect(getSetting('k')).toBe('two');
	});
});

describe('ui settings', () => {
	it('default when nothing is stored', () => {
		expect(getUiSettings()).toEqual({ layout: 'compact', frequentRows: 1, iconPlates: 'auto' });
	});

	it('round-trip and ignore garbage in the table', () => {
		saveUiSettings({ layout: 'columns', frequentRows: 0, iconPlates: 'off' });
		expect(getUiSettings()).toEqual({ layout: 'columns', frequentRows: 0, iconPlates: 'off' });
		setSetting('ui.layout', 'wild');
		setSetting('ui.frequentRows', '7');
		expect(getUiSettings()).toMatchObject({ layout: 'compact', frequentRows: 1 });
	});
});
