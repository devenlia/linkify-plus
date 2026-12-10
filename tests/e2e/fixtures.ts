import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Links in the tests point at the app itself: favicon lookups then work
 * without any network access, and /login has both a title and an icon.
 */
export const SELF_URL = 'http://127.0.0.1:4173/login';
export const SELF_TITLE = 'Log in · Linkify+';
/**
 * Connection refused immediately, so a lookup fails fast. Not one of the
 * classic dead ports like 9: fetch refuses those outright as "bad ports".
 */
export const DEAD_URL = 'http://127.0.0.1:59999/';

/** A name no other test uses, since all tests share one database. */
export const unique = (label: string): string =>
	`${label} ${Math.random().toString(36).slice(2, 8)}`;

export const section = (page: Page, name: string): Locator =>
	page.getByRole('region', { name, exact: true });

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A link tile. Its accessible name ends with "Tags: …" when it has tags. */
export const tile = (scope: Page | Locator, name: string): Locator =>
	scope.getByRole('link', { name: new RegExp(`^${escape(name)}( Tags: .*)?$`) });

/** Switches edit mode on or off; a no-op when it already is. */
export async function setEditMode(page: Page, on: boolean): Promise<void> {
	const toggle = page.getByRole('banner').getByRole('button', { name: on ? 'Edit' : 'Done', exact: true });
	if (await toggle.isVisible()) await toggle.click();
	await expect(
		page.getByRole('banner').getByRole('button', { name: on ? 'Done' : 'Edit', exact: true })
	).toBeVisible();
}

/** Everything is added in edit mode; this leaves the page in it. */
export async function openAddMenu(page: Page, item: 'Link' | 'Category' | 'Manage tags') {
	await setEditMode(page, true);
	if (item === 'Link') {
		await page.getByRole('button', { name: 'Add link to Uncategorized', exact: true }).click();
	} else if (item === 'Category') {
		await page.getByRole('main').getByRole('button', { name: 'Category', exact: true }).click();
	} else {
		await page.getByRole('banner').getByRole('button', { name: 'Manage tags', exact: true }).click();
	}
}

export async function createCategory(page: Page, name: string): Promise<Locator> {
	await openAddMenu(page, 'Category');
	const dialog = page.getByRole('dialog', { name: 'New category' });
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();
	await setEditMode(page, false);
	const created = section(page, name);
	await expect(created).toBeVisible();
	return created;
}

export async function createLink(
	page: Page,
	{ name, url = DEAD_URL, category }: { name: string; url?: string; category?: string }
): Promise<void> {
	if (category) {
		await setEditMode(page, true);
		await section(page, category).getByRole('button', { name: `Add link to ${category}` }).click();
	} else {
		await openAddMenu(page, 'Link');
	}
	const dialog = page.getByRole('dialog', { name: 'New link' });
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByLabel('URL').fill(url);
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();
	await setEditMode(page, false);
	await expect(tile(page, name).first()).toBeVisible();
}

/** Opens the edit dialog of a link, which leaves the page in edit mode. */
export async function editLink(page: Page, scope: Locator, name: string): Promise<Locator> {
	await setEditMode(page, true);
	await scope.getByRole('button', { name: `Edit ${name}` }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit link' });
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Link names of a section, in the order they are shown. */
export const order = (scope: Locator): Promise<string[]> =>
	scope.locator('a[href] [data-link-name]').allTextContents();

/** Opens the settings dialog, clicks the given choices by label and saves. */
export async function saveSettings(page: Page, choices: string[]) {
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
	await expect(dialog).toBeVisible();
	for (const choice of choices) await dialog.getByText(choice, { exact: true }).click();
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();
}
