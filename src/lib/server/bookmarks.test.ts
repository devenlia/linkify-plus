import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../test/helpers';
import { importBookmarks, isBookmarkFile, parseBookmarks, previewBookmarks } from './bookmarks';
import { createCategory, listCategories } from './db/categories';
import { createLink, listLinks } from './db/links';
import { createTag } from './db/tags';

beforeEach(resetDb);

/** Shaped like a Firefox export; Chrome writes the same without the extras. */
const FILE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks Menu</H1>
<DL><p>
    <DT><A HREF="https://loose.lan/?tags=x&amp;b=2" ICON="data:image/png;base64,iVBORw0KGgo=" TAGS="ops,unknown">A &amp; B &lt;3</A>
    <DD>First line
second line
    <HR>
    <DT><H3 ADD_DATE="1" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
    <DD>Folder description
    <DL><p>
        <DT><A HREF="http://bar.lan/">In the bar</A>
        <DT><H3>Media</H3>
        <DL><p>
            <DT><A HREF="https://plex.lan/">Plex</A>
            <DT><H3>Music</H3>
            <DL><p>
                <DT><A HREF="https://navidrome.lan/" TITLE="a > b">Navidrome</A>
                <DT><H3>Archive</H3>
                <DL><p>
                    <DT><A HREF="https://deep.lan/"></A>
                </DL><p>
            </DL><p>
            <DT><A HREF="https://jellyfin.lan/">Jellyfin</A>
        </DL><p>
        <DT><A HREF="javascript:alert(1)">Bookmarklet</A>
        <DT><A HREF="place:sort=8">Most visited</A>
        <DT><A HREF="file:///etc/hosts">Hosts</A>
    </DL><p>
    <DT><H3 UNFILED_BOOKMARKS_FOLDER="true">Other</H3>
    <DL><p>
        <DT><A HREF="https://other.lan/">Other</A>
    </DL><p>
</DL>`;

describe('parseBookmarks', () => {
	it('recognises a bookmark file', () => {
		expect(isBookmarkFile(FILE)).toBe(true);
		expect(isBookmarkFile('<html><a href="https://a.lan">x</a></html>')).toBe(false);
	});

	it('reads names, folders and descriptions', () => {
		const { bookmarks, skipped } = parseBookmarks(FILE);
		expect(skipped).toBe(3);
		expect(bookmarks[0]).toEqual({
			name: 'A & B <3',
			url: 'https://loose.lan/?tags=x&b=2',
			description: 'First line second line',
			tags: ['ops', 'unknown'],
			path: []
		});
		expect(bookmarks.slice(1).map(({ name, path }) => [name, ...path])).toEqual([
			['In the bar'],
			['Plex', 'Media'],
			['Navidrome', 'Media', 'Music'],
			// Below the second level, and named after its host for lack of a title.
			['deep.lan', 'Media', 'Music'],
			['Jellyfin', 'Media'],
			['Other']
		]);
		expect(bookmarks.slice(1).every((entry) => entry.description === null)).toBe(true);
	});

	it('survives a file that stops in the middle', () => {
		expect(parseBookmarks('<DL><DT><H3>Half').bookmarks).toEqual([]);
		expect(parseBookmarks('</DL></DL><DL><DT><A HREF="https://a.lan/">A').bookmarks).toMatchObject([
			{ name: 'A', path: [] }
		]);
	});
});

describe('previewBookmarks', () => {
	it('marks what is already there, and repeats within the file', () => {
		createLink({
			name: 'Plex',
			url: 'http://plex.lan',
			categoryId: null,
			description: null,
			iconOverride: null,
			tags: []
		});
		const { bookmarks } = parseBookmarks(`<DL>
			<A HREF="https://plex.lan/">a</A><A HREF="https://plex.lan/web">b</A>
			<A HREF="https://plex.lan/web/">c</A><A HREF="https://plex.lan/web#d">d</A></DL>`);
		const [folder] = previewBookmarks(bookmarks);
		expect(folder.entries.map((entry) => entry.duplicate)).toEqual([true, false, true, false]);
	});
});

describe('importBookmarks', () => {
	it('creates categories once and reuses existing ones', () => {
		const media = createCategory('media', 'lucide:tv');
		createTag('Ops', '#ef4444');
		importBookmarks(parseBookmarks(FILE).bookmarks);

		const categories = listCategories();
		expect(categories.map((category) => [category.name, category.parentId])).toEqual([
			['media', null],
			['Music', media]
		]);
		const links = listLinks();
		expect(links).toHaveLength(7);
		expect(links.find((link) => link.name === 'Plex')?.categoryId).toBe(media);
		expect(links.find((link) => link.name === 'A & B <3')?.tags).toEqual(['Ops']);
		expect(
			links.filter((link) => link.categoryId === media).map((link) => [link.name, link.sortIndex])
		).toEqual([
			['Plex', 0],
			['Jellyfin', 1]
		]);
	});

	it('creates no category for folders without a chosen link', () => {
		importBookmarks(parseBookmarks(FILE).bookmarks.filter((entry) => !entry.path.length));
		expect(listCategories()).toEqual([]);
	});
});
