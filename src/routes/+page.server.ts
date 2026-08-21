import { fail } from '@sveltejs/kit';
import {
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
	listLinks,
	reorderLinks,
	setLinkIcon,
	updateLink,
	type LinkInput
} from '$lib/server/db/links';
import { listTags, parseTagInput } from '$lib/server/db/tags';
import { normalizeUrl, resolveSite } from '$lib/server/favicon';
import { faviconErrorMessage } from '$lib/types';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	categories: listCategories(),
	links: listLinks(),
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

function parseIdList(value: string): number[] {
	return value
		.split(',')
		.map((part) => Number(part.trim()))
		.filter((id) => Number.isInteger(id) && id > 0);
}

/** Reads the shared link form, resolving URL, name fallback and icon. */
async function readLinkForm(
	data: FormData
): Promise<{ input: LinkInput; iconId: number | null } | { error: string }> {
	const url = normalizeUrl(text(data, 'url'));
	if (!url) return { error: 'Bitte eine gültige URL angeben.' };

	// Cached per origin, so this is a no-op for a second link to the same host.
	const site = await resolveSite(url);

	const name = text(data, 'name') || site.title || new URL(url).hostname;

	return {
		input: {
			name: name.slice(0, 120),
			url,
			categoryId: optionalNumber(data, 'categoryId'),
			description: text(data, 'description').slice(0, 300) || null,
			iconOverride: text(data, 'iconOverride').slice(0, 300) || null,
			tags: parseTagInput(text(data, 'tags'))
		},
		iconId: site.iconId
	};
}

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
		if (!link) return fail(400, { error: 'Unbekannter Link.' });

		const site = await resolveSite(link.url, { force: true });
		setLinkIcon(link.id, site.iconId);

		if (site.error) return fail(422, { error: faviconErrorMessage(site.error) });
		return { success: true };
	},

	createCategory: async ({ request }) => {
		const data = await request.formData();
		const name = text(data, 'name');
		if (!name) return fail(400, { error: 'Bitte einen Namen angeben.' });
		createCategory(name.slice(0, 60), text(data, 'icon').slice(0, 16) || null);
		return { success: true };
	},

	updateCategory: async ({ request }) => {
		const data = await request.formData();
		const id = requireId(data);
		const name = text(data, 'name');
		if (!id || !name) return fail(400, { error: 'Bitte einen Namen angeben.' });
		updateCategory(id, name.slice(0, 60), text(data, 'icon').slice(0, 16) || null);
		return { success: true };
	},

	deleteCategory: async ({ request }) => {
		const id = requireId(await request.formData());
		if (!id) return fail(400, { error: 'Unbekannte Kategorie.' });
		// Links survive and move to the "Ohne Kategorie" group.
		deleteCategory(id);
		return { success: true };
	},

	reorderLinks: async ({ request }) => {
		const data = await request.formData();
		const ids = parseIdList(text(data, 'ids'));
		if (!ids.length) return fail(400, { error: 'Keine Reihenfolge übermittelt.' });
		reorderLinks(optionalNumber(data, 'categoryId'), ids);
		return { success: true };
	},

	reorderCategories: async ({ request }) => {
		const ids = parseIdList(text(await request.formData(), 'ids'));
		if (!ids.length) return fail(400, { error: 'Keine Reihenfolge übermittelt.' });
		reorderCategories(ids);
		return { success: true };
	}
};
