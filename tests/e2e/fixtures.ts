import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Links in the tests point at the app itself: favicon lookups then work
 * without any network access, and /login has both a title and an icon.
 */
export const SELF_URL = 'http://127.0.0.1:4173/login';
export const SELF_TITLE = 'Anmelden · Linkify+';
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

export async function openAddMenu(page: Page, item: 'Link' | 'Kategorie' | 'Tags verwalten') {
	await page.getByRole('button', { name: 'Hinzufügen' }).click();
	await page.getByRole('menuitem', { name: item }).click();
}

export async function createCategory(page: Page, name: string): Promise<Locator> {
	await openAddMenu(page, 'Kategorie');
	const dialog = page.getByRole('dialog', { name: 'Neue Kategorie' });
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();
	const created = section(page, name);
	await expect(created).toBeVisible();
	return created;
}

export async function createLink(
	page: Page,
	{ name, url = DEAD_URL, category }: { name: string; url?: string; category?: string }
): Promise<void> {
	if (category) {
		const group = section(page, category);
		await group.getByRole('heading').hover();
		await group.getByRole('button', { name: `Link in ${category} anlegen` }).click();
	} else {
		await openAddMenu(page, 'Link');
	}
	const dialog = page.getByRole('dialog', { name: 'Neuer Link' });
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByLabel('URL').fill(url);
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();
	await expect(tile(page, name).first()).toBeVisible();
}

export async function editLink(page: Page, scope: Locator, name: string): Promise<Locator> {
	await tile(scope, name).hover();
	await scope.getByRole('button', { name: `${name} bearbeiten` }).click();
	const dialog = page.getByRole('dialog', { name: 'Link bearbeiten' });
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Link names of a section, in the order they are shown. */
export const order = (scope: Locator): Promise<string[]> =>
	scope.locator('a[href] span.line-clamp-2').allTextContents();
