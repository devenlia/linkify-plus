import { fail } from '@sveltejs/kit';
import {
	categoryExists,
	createCategory,
	deleteCategory,
	listCategories,
	reorderCategories,
	updateCategory
} from '$lib/server/db/categories';
import {
	createLink,
	deleteLink,
	getLink,
	linkExists,
	listLinks,
	reorderLinks,
	setLinkIcon,
	updateLink,
	type LinkInput
} from '$lib/server/db/links';
import {
	createTag,
	deleteTag,
	getTag,
	listTags,
	parseTagInput,
	tagNameTaken,
	updateTag
} from '$lib/server/db/tags';
import { normalizeUrl, resolveSite } from '$lib/server/favicon';
import { getIcon } from '$lib/server/icons';
import { logoName } from '$lib/server/logos';
import { faviconErrorMessage, LOGO_PREFIX, randomTagColor } from '$lib/types';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	// The icon sets never leave the server, so each category carries the markup
	// for its own icon.
	categories: listCategories().map((category) => ({
		...category,
		iconSvg: getIcon(category.icon)
	})),
	// Same reason as the categories: an icon-library override is resolved here
	// so no icon data has to reach the browser.
	links: listLinks().map((link) => ({ ...link, iconSvg: getIcon(link.iconOverride) })),
	tags: listTags()
});

const text = (data: FormData, key: string): string => String(data.get(key) ?? '').trim();

function optionalNumber(data: FormData, key: string): number | null {
	const raw = text(data, key);
	if (!raw) return null;
	const value = Number(raw);
	return Number.isInteger(value) && value > 0 ? value : null;
}

function requireId(data: FormData, key = 'id'): number | null {
	const value = Number(text(data, key));
	return Number.isInteger(value) && value > 0 ? value : null;
}

/** Drops a `logo:` reference to a logo this build does not ship. */
function iconOverrideOf(data: FormData): string | null {
	const value = text(data, 'iconOverride').slice(0, 300);
	if (!value) return null;
	if (value.startsWith(LOGO_PREFIX)) return logoName(value) ? value : null;
	return value;
}

/** Only accepts a full hex colour; anything else gets `fallback`. */
function colorOf(data: FormData, fallback: string): string {
	const raw = text(data, 'color');
	return /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : fallback;
}

function tagName(data: FormData): string {
	return text(data, 'name').replace(/\s+/g, ' ').slice(0, 32);
}

function parseIdList(value: string): number[] {
	const ids = value
		.split(',')
		.map((part) => Number(part.trim()))
		.filter((id) => Number.isInteger(id) && id > 0);
	// A duplicate would give one row two positions; the last one would win.
	return [...new Set(ids)];
}

/** Reads the shared link form, resolving URL, name fallback and icon. */
async function readLinkForm(
	data: FormData
): Promise<{ input: LinkInput; iconId: number | null } | { error: string }> {
	const url = normalizeUrl(text(data, 'url'));
	if (!url) return { error: 'Bitte eine gültige URL angeben.' };

	const typedName = text(data, 'name');
	// Cached per origin, so this is a no-op for a second link to the same host
	// — unless the name is empty and the page title has to stand in for it.
	const site = await resolveSite(url, { title: !typedName });

	const name = typedName || site.title || new URL(url).hostname;

	// The category may have been deleted in another tab while the dialog was
	// open. Saving the link without it beats failing on the foreign key.
	const categoryId = optionalNumber(data, 'categoryId');

	return {
		input: {
			name: name.slice(0, 120),
			url,
			categoryId: categoryId && categoryExists(categoryId) ? categoryId : null,
			description: text(data, 'description').slice(0, 300) || null,
			iconOverride: iconOverrideOf(data),
			tags: parseTagInput(text(data, 'tags'))
		},
		iconId: site.iconId
	};
}

const LINK_GONE = 'Den Link gibt es nicht mehr. Bitte die Seite neu laden.';

export const actions: Actions = {
	createLink: async ({ request }) => {
		const parsed = await readLinkForm(await request.formData());
		if ('error' in parsed) return fail(400, { error: parsed.error });

		const id = createLink(parsed.input);
		setLinkIcon(id, parsed.iconId);
		return { success: true };
	},

	updateLink: async ({ request }) => {
		const data = await request.formData();
		const id = requireId(data);
		if (!id) return fail(400, { error: 'Unbekannter Link.' });
		// Deleted in another tab: writing its tags would violate the foreign key.
		if (!linkExists(id)) return fail(404, { error: LINK_GONE });

		const parsed = await readLinkForm(data);
		if ('error' in parsed) return fail(400, { error: parsed.error });

		updateLink(id, parsed.input);
		setLinkIcon(id, parsed.iconId);
		return { success: true };
	},

	deleteLink: async ({ request }) => {
		const id = requireId(await request.formData());
		if (!id) return fail(400, { error: 'Unbekannter Link.' });
		deleteLink(id);
		return { success: true };
	},

	refreshIcon: async ({ request }) => {
		const id = requireId(await request.formData());
		const link = id ? getLink(id) : undefined;
		if (!link) return fail(404, { error: LINK_GONE });

		const site = await resolveSite(link.url, { force: true, title: false });
		setLinkIcon(link.id, site.iconId);

		if (site.error) {
			return fail(422, { error: faviconErrorMessage(site.error), iconHash: site.iconHash });
		}
		// The dialog stays open, so it needs the new icon to show it.
		return { success: true, iconHash: site.iconHash };
	},

	createCategory: async ({ request }) => {
		const data = await request.formData();
		const name = text(data, 'name');
		if (!name) return fail(400, { error: 'Bitte einen Namen angeben.' });
		createCategory(name.slice(0, 60), text(data, 'icon').slice(0, 64) || null);
		return { success: true };
	},

	updateCategory: async ({ request }) => {
		const data = await request.formData();
		const id = requireId(data);
		const name = text(data, 'name');
		if (!id || !name) return fail(400, { error: 'Bitte einen Namen angeben.' });
		if (!updateCategory(id, name.slice(0, 60), text(data, 'icon').slice(0, 64) || null)) {
			return fail(404, { error: 'Die Kategorie gibt es nicht mehr. Bitte die Seite neu laden.' });
		}
		return { success: true };
	},

	deleteCategory: async ({ request }) => {
		const id = requireId(await request.formData());
		if (!id) return fail(400, { error: 'Unbekannte Kategorie.' });
		// Links survive and move to the "Ohne Kategorie" group.
		deleteCategory(id);
		return { success: true };
	},

	createTag: async ({ request }) => {
		const data = await request.formData();
		const name = tagName(data);
		if (!name) return fail(400, { error: 'Bitte einen Namen angeben.' });
		// Tag names are unique regardless of case; never touch the existing one.
		if (!createTag(name, colorOf(data, randomTagColor()))) {
			return fail(409, { error: `Den Tag „${name}“ gibt es schon.` });
		}
		return { success: true };
	},

	updateTag: async ({ request }) => {
		const data = await request.formData();
		const id = requireId(data);
		const name = tagName(data);
		if (!id || !name) return fail(400, { error: 'Bitte einen Namen angeben.' });
		const tag = getTag(id);
		if (!tag) return fail(404, { error: 'Den Tag gibt es nicht mehr. Bitte die Seite neu laden.' });
		// Tag names are NOCASE unique, so this would violate the index.
		if (tagNameTaken(name, id)) return fail(409, { error: `Den Tag „${name}“ gibt es schon.` });
		// A rename without a valid colour keeps the colour it had.
		updateTag(id, name, colorOf(data, tag.color));
		return { success: true };
	},

	deleteTag: async ({ request }) => {
		const id = requireId(await request.formData());
		if (!id) return fail(400, { error: 'Unbekannter Tag.' });
		// Removes it from every link it was attached to.
		deleteTag(id);
		return { success: true };
	},

	reorderLinks: async ({ request }) => {
		const data = await request.formData();
		const ids = parseIdList(text(data, 'ids'));
		if (!ids.length) return fail(400, { error: 'Keine Reihenfolge übermittelt.' });
		const categoryId = optionalNumber(data, 'categoryId');
		if (categoryId !== null && !categoryExists(categoryId)) {
			return fail(404, { error: 'Die Kategorie gibt es nicht mehr. Bitte die Seite neu laden.' });
		}
		reorderLinks(categoryId, ids);
		return { success: true };
	},

	reorderCategories: async ({ request }) => {
		const ids = parseIdList(text(await request.formData(), 'ids'));
		if (!ids.length) return fail(400, { error: 'Keine Reihenfolge übermittelt.' });
		reorderCategories(ids);
		return { success: true };
	}
};
