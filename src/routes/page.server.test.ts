import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actions, load } from './+page.server';
import { categoryExists, createCategory, listCategories } from '#lib/server/db/categories.ts';
import { createLink, getLink, listLinks } from '#lib/server/db/links.ts';
import { createBackup } from '#lib/server/backup.ts';
import { pendingIcons } from '#lib/server/icon-queue.ts';
import { setLocale } from '#lib/i18n/index.ts';
import type { LinkView } from '#lib/types.ts';
import { createTag, getTag, listTags } from '#lib/server/db/tags.ts';
import {
	html,
	image,
	isFailure,
	mockFetch,
	networkError,
	PNG,
	postRequest,
	resetDb,
	type Failure
} from '../test/helpers';

type ActionName = keyof typeof actions;

/** Calls a form action the way SvelteKit would for a POST to `?/<name>`. */
async function act(name: ActionName, fields: Record<string, string>, cookies = cookieJar()) {
	const url = `http://links.lan/?/${name}`;
	const request = postRequest(url, fields);
	const action = actions[name] as (event: RequestEvent) => unknown;
	return action({ request, cookies, url: new URL(url) } as unknown as RequestEvent);
}

/** Just enough of SvelteKit's cookies for the settings, which live in one. */
function cookieJar() {
	const jar = new Map<string, string>();
	return {
		jar,
		get: (name: string) => jar.get(name),
		set: (name: string, value: string) => void jar.set(name, value)
	};
}

async function fails(name: ActionName, fields: Record<string, string>): Promise<Failure> {
	const result = await act(name, fields);
	if (!isFailure(result)) throw new Error(`Expected ${name} to fail, got ${JSON.stringify(result)}`);
	return result;
}

const linkInput = (overrides: Partial<Parameters<typeof createLink>[0]> = {}) => ({
	name: 'Grafana',
	url: 'https://grafana.lan/',
	categoryId: null,
	description: null,
	iconOverride: null,
	tags: [],
	...overrides
});

beforeEach(() => {
	resetDb();
	// No test may reach the network; every host is unreachable unless mocked.
	mockFetch({});
});

describe('load', () => {
	it('resolves library icons on the server', async () => {
		createCategory('Servers', 'lucide:server');
		createLink(linkInput({ iconOverride: 'lucide:database' }));
		createTag('ops', '#ef4444');

		const data = (await load({ cookies: cookieJar() } as never)) as Exclude<
			Awaited<ReturnType<typeof load>>,
			void
		>;
		expect(data.categories[0].iconSvg?.id).toBe('lucide:server');
		expect(data.links[0].iconSvg?.id).toBe('lucide:database');
		expect(data.tags).toHaveLength(1);
		expect(data.settings).toEqual({ layout: 'compact', frequentRows: 1, iconPlates: 'auto' });
	});

	it('resolves the theme variants of a library logo', async () => {
		createLink(linkInput({ iconOverride: 'logo:github' }));
		createLink(linkInput({ name: 'Jellyfin', iconOverride: 'logo:jellyfin' }));

		const data = (await load({ cookies: cookieJar() } as never)) as Exclude<
			Awaited<ReturnType<typeof load>>,
			void
		>;
		const byName = (name: string) => (data.links as LinkView[]).find((link) => link.name === name);
		expect(byName('Grafana')?.themedLogo).toEqual({ light: 'github', dark: 'github-light' });
		expect(byName('Jellyfin')?.themedLogo).toBeNull();
	});
});

describe('createLink', () => {
	it('refuses an invalid URL', async () => {
		expect((await fails('createLink', { url: 'ftp://files.lan' })).status).toBe(400);
		expect(listLinks()).toEqual([]);
	});

	it('normalises the URL and falls back to the hostname for the name', async () => {
		mockFetch({ 'https://grafana.lan/': networkError('ENOTFOUND') });
		await act('createLink', { url: 'grafana.lan', name: '' });
		expect(listLinks()[0]).toMatchObject({ url: 'https://grafana.lan/', name: 'grafana.lan' });
	});

	it('takes the page title when no name is given', async () => {
		mockFetch({
			'https://grafana.lan/': html('<title>Grafana</title><link rel="icon" href="/fav.png">'),
			'https://grafana.lan/fav.png': image(PNG)
		});
		await act('createLink', { url: 'https://grafana.lan/' });
		const [link] = listLinks();
		expect(link.name).toBe('Grafana');
		expect(link.iconHash).toMatch(/^[0-9a-f]{32}$/);
	});

	it('does not fetch the page for a title it does not need', async () => {
		mockFetch({
			'https://grafana.lan/': html('<link rel="icon" href="/fav.png">'),
			'https://grafana.lan/fav.png': image(PNG)
		});
		await act('createLink', { url: 'https://grafana.lan/', name: 'One' });

		const { urls } = mockFetch({});
		await act('createLink', { url: 'https://grafana.lan/other', name: 'Two' });
		expect(urls()).toEqual([]);
		expect(listLinks()[1].iconHash).toBe(listLinks()[0].iconHash);
	});

	it('saves into "no category" when the category was deleted meanwhile', async () => {
		// Used to fail on the foreign key with a 500.
		await act('createLink', { url: 'https://a.lan', name: 'A', categoryId: '999' });
		expect(listLinks()[0].categoryId).toBeNull();
	});

	it('drops logo references to logos that are not bundled', async () => {
		await act('createLink', { url: 'https://a.lan', name: 'A', iconOverride: 'logo:../../secret' });
		await act('createLink', { url: 'https://b.lan', name: 'B', iconOverride: 'logo:jellyfin' });
		expect(listLinks().map((link) => link.iconOverride)).toEqual([null, 'logo:jellyfin']);
	});

	it('only attaches tags that exist', async () => {
		createTag('Media', '#ef4444');
		await act('createLink', { url: 'https://a.lan', name: 'A', tags: 'media, invented' });
		expect(listLinks()[0].tags).toEqual(['Media']);
		expect(listTags()).toHaveLength(1);
	});
});

describe('updateLink', () => {
	it('updates every field', async () => {
		const category = createCategory('Media', null);
		const id = createLink(linkInput());
		await act('updateLink', {
			id: String(id),
			url: 'https://jellyfin.lan',
			name: 'Jellyfin',
			categoryId: String(category),
			description: 'Filme',
			iconOverride: 'logo:jellyfin'
		});
		expect(getLink(id)).toMatchObject({
			url: 'https://jellyfin.lan/',
			name: 'Jellyfin',
			categoryId: category,
			description: 'Filme',
			iconOverride: 'logo:jellyfin'
		});
	});

	it('reports a link deleted in another tab instead of crashing', async () => {
		// Used to throw a FOREIGN KEY error while writing the tags.
		createTag('ops', '#ef4444');
		const failure = await fails('updateLink', {
			id: '4711',
			url: 'https://a.lan',
			name: 'A',
			tags: 'ops'
		});
		expect(failure.status).toBe(404);
	});

	it('refuses a missing id', async () => {
		expect((await fails('updateLink', { url: 'https://a.lan' })).status).toBe(400);
	});
});

describe('deleteLink', () => {
	it('deletes the link', async () => {
		const id = createLink(linkInput());
		await act('deleteLink', { id: String(id) });
		expect(getLink(id)).toBeUndefined();
	});
});

describe('refreshIcon', () => {
	it('returns the new icon so the open dialog can show it', async () => {
		const id = createLink(linkInput());
		mockFetch({
			'https://grafana.lan/': html('<link rel="icon" href="/fav.png">'),
			'https://grafana.lan/fav.png': image(PNG)
		});
		const result = (await act('refreshIcon', { id: String(id) })) as { iconHash: string };
		expect(result.iconHash).toMatch(/^[0-9a-f]{32}$/);
		expect(getLink(id)?.iconHash).toBe(result.iconHash);
	});

	it('explains a failure', async () => {
		const id = createLink(linkInput());
		mockFetch({ 'https://grafana.lan/': networkError('ENOTFOUND') });
		const failure = await fails('refreshIcon', { id: String(id) });
		expect(failure.status).toBe(422);
		expect(failure.data.error).toMatch(/Hostname/);
	});

	it('explains it in the configured language', async () => {
		const id = createLink(linkInput());
		mockFetch({ 'https://grafana.lan/': networkError('ENOTFOUND') });
		setLocale('de');
		try {
			expect((await fails('refreshIcon', { id: String(id) })).data.error).toMatch(
				/Hostname nicht auflösbar/
			);
		} finally {
			setLocale('en');
		}
	});

	it('reports an unknown link', async () => {
		expect((await fails('refreshIcon', { id: '4711' })).status).toBe(404);
	});
});

describe('categories', () => {
	it('are created, renamed and deleted', async () => {
		await act('createCategory', { name: '  Media  ', icon: 'lucide:film' });
		const [category] = listCategories();
		expect(category).toMatchObject({ name: 'Media', icon: 'lucide:film' });

		await act('updateCategory', { id: String(category.id), name: 'Filme', icon: '' });
		expect(listCategories()[0]).toMatchObject({ id: category.id, name: 'Filme', icon: null });

		await act('deleteCategory', { id: String(category.id) });
		expect(categoryExists(category.id)).toBe(false);
	});

	it('need a name', async () => {
		expect((await fails('createCategory', { name: '   ' })).status).toBe(400);
	});

	it('report a rename of a category that is gone', async () => {
		expect((await fails('updateCategory', { id: '4711', name: 'Ghost' })).status).toBe(404);
	});

	it('nest one level deep and keep a sort mode', async () => {
		const parent = createCategory('Medien', null);
		await act('createCategory', { name: 'Downloads', parentId: String(parent), sortMode: 'name' });
		const child = listCategories().find((category) => category.name === 'Downloads')!;
		expect(child).toMatchObject({ parentId: parent, sortMode: 'name' });

		// A subcategory cannot take children of its own …
		const nested = await fails('createCategory', { name: 'Tiefer', parentId: String(child.id) });
		expect(nested.status).toBe(400);
		// … and a parent cannot become a subcategory.
		const other = createCategory('Infra', null);
		const moved = await fails('updateCategory', {
			id: String(parent),
			name: 'Medien',
			parentId: String(other)
		});
		expect(moved.status).toBe(400);
		expect(listCategories().find((category) => category.id === parent)?.parentId).toBeNull();
	});

	it('ignore an unknown parent, itself as parent and an unknown sort mode', async () => {
		const id = createCategory('A', null);
		await act('updateCategory', { id: String(id), name: 'A', parentId: String(id), sortMode: 'x' });
		expect(listCategories()[0]).toMatchObject({ parentId: null, sortMode: 'manual' });
		await act('createCategory', { name: 'B', parentId: '4711' });
		expect(listCategories().find((category) => category.name === 'B')?.parentId).toBeNull();
	});

	it('leave their links in place when deleted', async () => {
		const category = createCategory('Media', null);
		const id = createLink(linkInput({ categoryId: category }));
		await act('deleteCategory', { id: String(category) });
		expect(getLink(id)?.categoryId).toBeNull();
	});
});

describe('settings', () => {
	const settingsOf = async (cookies: ReturnType<typeof cookieJar>) =>
		((await load({ cookies } as never)) as { settings: unknown }).settings;

	it('belong to the browser, not the instance', async () => {
		const mine = cookieJar();
		await act('saveSettings', { layout: 'columns', frequentRows: '0', iconPlates: 'off' }, mine);
		expect(await settingsOf(mine)).toEqual({ layout: 'columns', frequentRows: 0, iconPlates: 'off' });
		expect(await settingsOf(cookieJar())).toEqual({ layout: 'compact', frequentRows: 1, iconPlates: 'auto' });
	});

	it('keep the current value when a submitted one is invalid', async () => {
		const mine = cookieJar();
		await act('saveSettings', { layout: 'columns', frequentRows: '2', iconPlates: 'off' }, mine);
		await act('saveSettings', { layout: 'huge', frequentRows: '9', iconPlates: 'maybe' }, mine);
		expect(await settingsOf(mine)).toEqual({ layout: 'columns', frequentRows: 2, iconPlates: 'off' });
	});
});

describe('tags', () => {
	it('are created with the chosen colour', async () => {
		await act('createTag', { name: ' Home   Lab ', color: '#22C55E' });
		expect(listTags()).toEqual([{ id: expect.any(Number), name: 'Home Lab', color: '#22c55e' }]);
	});

	it('refuse a duplicate name instead of recolouring the existing tag', async () => {
		const tag = createTag('Media', '#ef4444')!;
		const failure = await fails('createTag', { name: 'media', color: '#3b82f6' });
		expect(failure.status).toBe(409);
		expect(getTag(tag.id)).toMatchObject({ name: 'Media', color: '#ef4444' });
	});

	it('keep their colour when renamed without one', async () => {
		const tag = createTag('ops', '#ef4444')!;
		await act('updateTag', { id: String(tag.id), name: 'Ops' });
		expect(getTag(tag.id)).toMatchObject({ name: 'Ops', color: '#ef4444' });
	});

	it('cannot be renamed onto another tag', async () => {
		createTag('Media', '#ef4444');
		const tag = createTag('Music', '#3b82f6')!;
		expect((await fails('updateTag', { id: String(tag.id), name: 'MEDIA' })).status).toBe(409);
	});

	it('report a tag that is gone', async () => {
		expect((await fails('updateTag', { id: '4711', name: 'x', color: '#ef4444' })).status).toBe(
			404
		);
	});

	it('are deleted', async () => {
		const tag = createTag('ops', '#ef4444')!;
		await act('deleteTag', { id: String(tag.id) });
		expect(listTags()).toEqual([]);
	});
});

describe('reordering', () => {
	it('moves links within and across categories', async () => {
		const a = createCategory('A', null);
		const b = createCategory('B', null);
		const x = createLink(linkInput({ name: 'x', categoryId: a }));
		const y = createLink(linkInput({ name: 'y', categoryId: b }));

		await act('reorderLinks', { categoryId: String(b), ids: `${x}, ${y}, ${x}` });
		expect(getLink(x)).toMatchObject({ categoryId: b, sortIndex: 0 });
		expect(getLink(y)).toMatchObject({ categoryId: b, sortIndex: 1 });

		await act('reorderLinks', { categoryId: '', ids: String(y) });
		expect(getLink(y)?.categoryId).toBeNull();
	});

	it('refuses a category that is gone', async () => {
		const x = createLink(linkInput());
		expect((await fails('reorderLinks', { categoryId: '4711', ids: String(x) })).status).toBe(404);
	});

	it('refuses an empty order', async () => {
		expect((await fails('reorderLinks', { ids: 'a,b' })).status).toBe(400);
		expect((await fails('reorderCategories', { ids: '' })).status).toBe(400);
	});

	it('reorders categories', async () => {
		const a = createCategory('A', null);
		const b = createCategory('B', null);
		await act('reorderCategories', { ids: `${b},${a}` });
		expect(listCategories().map((category) => category.name)).toEqual(['B', 'A']);
	});
});

describe('import and restore', () => {
	const upload = (name: ActionName, content: string, fields: Record<string, string> = {}) => {
		const body = new FormData();
		body.set('file', new File([content], 'upload'));
		for (const [key, value] of Object.entries(fields)) body.set(key, value);
		const request = new Request(`http://links.lan/?/${name}`, { method: 'POST', body });
		const action = actions[name] as (event: RequestEvent) => unknown;
		return action({ request } as unknown as RequestEvent);
	};

	const BOOKMARKS = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
	<DT><H3>Media</H3>
	<DL><p>
		<DT><A HREF="https://jellyfin.lan/">Jellyfin</A>
		<DT><A HREF="https://jellyfin.lan/web">Jellyfin Web</A>
		<DT><A HREF="https://plex.lan/">Plex</A>
	</DL><p>
</DL><p>`;

	it('previews bookmarks without changing anything', async () => {
		createLink(linkInput({ url: 'https://plex.lan/' }));
		expect(await upload('previewImport', BOOKMARKS)).toMatchObject({
			preview: {
				kind: 'bookmarks',
				skipped: 0,
				folders: [{ path: ['Media'], entries: [{ duplicate: false }, { duplicate: false }, { duplicate: true }] }]
			}
		});
		expect(listLinks()).toHaveLength(1);
		expect(listCategories()).toEqual([]);
	});

	it('imports the selection and fetches its icons in the background', async () => {
		const { urls } = mockFetch({
			'https://jellyfin.lan/': html('<link rel="icon" href="/i.png">'),
			'https://jellyfin.lan/i.png': image(PNG)
		});
		expect(await upload('importBookmarks', BOOKMARKS, { selected: '0,1,99' })).toEqual({ imported: 2 });
		expect(listLinks().map((link) => link.name)).toEqual(['Jellyfin', 'Jellyfin Web']);

		await vi.waitFor(() => expect(pendingIcons()).toBe(0));
		expect(listLinks().every((link) => link.iconHash)).toBe(true);
		// One lookup serves both links of the host.
		expect(urls()).toEqual(['https://jellyfin.lan/', 'https://jellyfin.lan/i.png']);
	});

	it('refuses an empty selection and files it does not know', async () => {
		expect(await upload('importBookmarks', BOOKMARKS, { selected: '' })).toMatchObject({ status: 400 });
		for (const content of ['', 'hello', '{}', '{broken', '<!DOCTYPE NETSCAPE-Bookmark-file-1>']) {
			expect(await upload('previewImport', content), content).toMatchObject({ status: 400 });
		}
	});

	it('previews and restores a backup', async () => {
		const category = createCategory('Media', null);
		createLink(linkInput({ categoryId: category }));
		const file = createBackup();
		resetDb();
		createLink(linkInput({ name: 'Other' }));

		expect(await upload('previewImport', file)).toMatchObject({
			preview: { kind: 'backup', links: 1, categories: 1, tags: 0 }
		});
		expect(listLinks()[0].name).toBe('Other');

		expect(await upload('restoreBackup', file)).toEqual({ success: true });
		expect(listLinks().map((link) => link.name)).toEqual(['Grafana']);
	});

	it('keeps everything when the backup is refused', async () => {
		createLink(linkInput());
		const broken = createBackup().replace('https://grafana.lan/', 'javascript:alert(1)');
		expect(await upload('restoreBackup', broken)).toMatchObject({
			status: 400,
			data: { error: expect.stringContaining('links[0].url') }
		});
		expect(listLinks()).toHaveLength(1);
	});
});
