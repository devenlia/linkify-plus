import { fail } from '@sveltejs/kit';
import {
	categoryExists,
	createCategory,
	deleteCategory,
	getCategory,
	hasChildren,
	listCategories,
	reorderCategories,
	updateCategory,
	type CategoryInput
} from '#lib/server/db/categories.ts';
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
} from '#lib/server/db/links.ts';
import {
	createTag,
	deleteTag,
	getTag,
	listTags,
	parseTagInput,
	tagNameTaken,
	updateTag
} from '#lib/server/db/tags.ts';
import { replaceContent } from '#lib/server/db/transfer.ts';
import { parseBackup } from '#lib/server/backup.ts';
import {
	importBookmarks,
	isBookmarkFile,
	parseBookmarks,
	previewBookmarks
} from '#lib/server/bookmarks.ts';
import { COLUMNS_COOKIE } from '#lib/columns.ts';
import { readUiSettings, writeUiSettings } from '#lib/server/ui-settings.ts';
import { normalizeUrl, resolveSite } from '#lib/server/favicon.ts';
import { pendingIcons, queueIcons } from '#lib/server/icon-queue.ts';
import { getIcon } from '#lib/server/icons.ts';
import { knownIconOverride, logoName, themedLogo } from '#lib/server/logos.ts';
import {
	faviconErrorMessage,
	isSortMode,
	parseUiSettings,
	randomTagColor,
	type ImportPreview
} from '#lib/types.ts';
import { t } from '#lib/i18n/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies }) => ({
	// The icon sets never leave the server, so each category carries the markup
	// for its own icon.
	categories: listCategories().map((category) => ({
		...category,
		iconSvg: getIcon(category.icon)
	})),
	// Same reason as the categories: an icon-library override is resolved here
	// so no icon data has to reach the browser.
	links: listLinks().map((link) => ({
		...link,
		iconSvg: getIcon(link.iconOverride),
		themedLogo: themedLogo(logoName(link.iconOverride))
	})),
	tags: listTags(),
	settings: readUiSettings(cookies),
	// Icons of an import arrive after its response; the page looks again until this is 0.
	pendingIcons: pendingIcons(),
	// How many cards fit side by side on this device, remembered by the column
	// view so the server renders the same board the browser will settle on.
	columnsHint: columnsHint(cookies?.get(COLUMNS_COOKIE))
});

function columnsHint(raw: string | undefined): number {
	const value = Number(raw);
	return Number.isInteger(value) && value >= 1 && value <= 12 ? value : 3;
}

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

const iconOverrideOf = (data: FormData): string | null =>
	knownIconOverride(text(data, 'iconOverride').slice(0, 300) || null);

/** Only accepts a full hex colour; anything else gets `fallback`. */
function colorOf(data: FormData, fallback: string): string {
	const raw = text(data, 'color');
	return /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : fallback;
}

function tagName(data: FormData): string {
	return text(data, 'name').replace(/\s+/g, ' ').slice(0, 32);
}

async function uploadedText(data: FormData): Promise<string> {
	const file = data.get('file');
	return file instanceof File ? (await file.text()).trim() : '';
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
	if (!url) return { error: t.errors.invalidUrl };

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

/**
 * Reads the category form. Subcategories are one level deep: the parent must
 * be a top-level category, and a category with children of its own stays at
 * the top.
 */
function readCategoryForm(data: FormData, id: number | null): CategoryInput | { error: string } {
	const name = text(data, 'name');
	if (!name) return { error: t.common.nameRequired };

	let parentId = optionalNumber(data, 'parentId');
	if (parentId !== null) {
		const parent = getCategory(parentId);
		if (!parent || parent.id === id) parentId = null;
		else if (parent.parentId !== null) {
			return { error: t.errors.nestedTooDeep };
		} else if (id !== null && hasChildren(id)) {
			return { error: t.errors.parentHasChildren };
		}
	}

	const sortMode = text(data, 'sortMode');
	return {
		name: name.slice(0, 60),
		icon: text(data, 'icon').slice(0, 64) || null,
		parentId,
		sortMode: isSortMode(sortMode) ? sortMode : 'manual'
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
		if (!id) return fail(400, { error: t.errors.unknownLink });
		// Deleted in another tab: writing its tags would violate the foreign key.
		if (!linkExists(id)) return fail(404, { error: t.errors.linkGone });

		const parsed = await readLinkForm(data);
		if ('error' in parsed) return fail(400, { error: parsed.error });

		updateLink(id, parsed.input);
		setLinkIcon(id, parsed.iconId);
		return { success: true };
	},

	deleteLink: async ({ request }) => {
		const id = requireId(await request.formData());
		if (!id) return fail(400, { error: t.errors.unknownLink });
		deleteLink(id);
		return { success: true };
	},

	refreshIcon: async ({ request }) => {
		const id = requireId(await request.formData());
		const link = id ? getLink(id) : undefined;
		if (!link) return fail(404, { error: t.errors.linkGone });

		const site = await resolveSite(link.url, { force: true, title: false });
		setLinkIcon(link.id, site.iconId);

		if (site.error) {
			return fail(422, { error: faviconErrorMessage(site.error), iconHash: site.iconHash });
		}
		// The dialog stays open, so it needs the new icon to show it.
		return { success: true, iconHash: site.iconHash };
	},

	createCategory: async ({ request }) => {
		const parsed = readCategoryForm(await request.formData(), null);
		if ('error' in parsed) return fail(400, { error: parsed.error });
		createCategory(parsed);
		return { success: true };
	},

	updateCategory: async ({ request }) => {
		const data = await request.formData();
		const id = requireId(data);
		if (!id) return fail(400, { error: t.common.nameRequired });
		if (!categoryExists(id)) return fail(404, { error: t.errors.categoryGone });
		const parsed = readCategoryForm(data, id);
		if ('error' in parsed) return fail(400, { error: parsed.error });
		if (!updateCategory(id, parsed)) return fail(404, { error: t.errors.categoryGone });
		return { success: true };
	},

	deleteCategory: async ({ request }) => {
		const id = requireId(await request.formData());
		if (!id) return fail(400, { error: t.errors.unknownCategory });
		// Links survive and move to the "Uncategorized" group.
		deleteCategory(id);
		return { success: true };
	},

	createTag: async ({ request }) => {
		const data = await request.formData();
		const name = tagName(data);
		if (!name) return fail(400, { error: t.common.nameRequired });
		// Tag names are unique regardless of case; never touch the existing one.
		if (!createTag(name, colorOf(data, randomTagColor()))) {
			return fail(409, { error: t.errors.tagExists(name) });
		}
		return { success: true };
	},

	updateTag: async ({ request }) => {
		const data = await request.formData();
		const id = requireId(data);
		const name = tagName(data);
		if (!id || !name) return fail(400, { error: t.common.nameRequired });
		const tag = getTag(id);
		if (!tag) return fail(404, { error: t.errors.tagGone });
		// Tag names are NOCASE unique, so this would violate the index.
		if (tagNameTaken(name, id)) return fail(409, { error: t.errors.tagExists(name) });
		// A rename without a valid colour keeps the colour it had.
		updateTag(id, name, colorOf(data, tag.color));
		return { success: true };
	},

	deleteTag: async ({ request }) => {
		const id = requireId(await request.formData());
		if (!id) return fail(400, { error: t.errors.unknownTag });
		// Removes it from every link it was attached to.
		deleteTag(id);
		return { success: true };
	},

	reorderLinks: async ({ request }) => {
		const data = await request.formData();
		const ids = parseIdList(text(data, 'ids'));
		if (!ids.length) return fail(400, { error: t.common.noOrder });
		const categoryId = optionalNumber(data, 'categoryId');
		if (categoryId !== null && !categoryExists(categoryId)) {
			return fail(404, { error: t.errors.categoryGone });
		}
		reorderLinks(categoryId, ids);
		return { success: true };
	},

	reorderCategories: async ({ request }) => {
		const ids = parseIdList(text(await request.formData(), 'ids'));
		if (!ids.length) return fail(400, { error: t.common.noOrder });
		reorderCategories(ids);
		return { success: true };
	},

	/** Reads a backup or a bookmark file and reports what it holds, without changing anything. */
	previewImport: async ({ request }) => {
		const content = await uploadedText(await request.formData());
		if (isBookmarkFile(content)) {
			const { bookmarks, skipped } = parseBookmarks(content);
			if (!bookmarks.length) return fail(400, { error: t.transfer.noBookmarks });
			const preview: ImportPreview = {
				kind: 'bookmarks',
				folders: previewBookmarks(bookmarks),
				skipped
			};
			return { preview };
		}
		if (!content.startsWith('{')) return fail(400, { error: t.transfer.unknownFile });

		const backup = parseBackup(content);
		if ('error' in backup) return fail(400, { error: backup.error });
		const preview: ImportPreview = {
			kind: 'backup',
			exportedAt: backup.exportedAt,
			links: backup.links.length,
			categories: backup.categories.length,
			tags: backup.tags.length
		};
		return { preview };
	},

	// The file is sent again with the confirmation, so the server keeps no state in between.
	importBookmarks: async ({ request }) => {
		const data = await request.formData();
		const { bookmarks } = parseBookmarks(await uploadedText(data));
		const selected = new Set(text(data, 'selected').split(',').filter(Boolean).map(Number));
		const chosen = bookmarks.filter((_, index) => selected.has(index));
		if (!chosen.length) return fail(400, { error: t.transfer.nothingSelected });
		queueIcons(importBookmarks(chosen));
		return { imported: chosen.length };
	},

	restoreBackup: async ({ request }) => {
		const backup = parseBackup(await uploadedText(await request.formData()));
		if ('error' in backup) return fail(400, { error: backup.error });
		queueIcons(replaceContent(backup));
		return { success: true };
	},

	// Per browser, not per instance: the instance defaults come from the environment.
	saveSettings: async ({ request, cookies, url }) => {
		const data = await request.formData();
		writeUiSettings(
			cookies,
			url,
			parseUiSettings(
				{
					layout: text(data, 'layout'),
					frequentRows: text(data, 'frequentRows'),
					iconPlates: text(data, 'iconPlates')
				},
				readUiSettings(cookies)
			)
		);
		return { success: true };
	}
};
