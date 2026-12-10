import { expect, test, type Page } from '@playwright/test';
import { createCategory, createLink, openAddMenu, order, section, setEditMode, unique } from './fixtures';

/** Makes every call of one form action fail as if the server were gone. */
const cutOff = (page: Page, action: string) =>
	page.route(
		(url) => url.search.includes(`/${action}`),
		(route) => route.abort('connectionrefused')
	);

test.beforeEach(async ({ page }) => {
	await page.goto('/');
});

test('a saved link is confirmed', async ({ page }) => {
	const name = unique('Bestätigt');
	await createLink(page, { name });
	await expect(page.getByRole('status').filter({ hasText: `${name} added` })).toBeVisible();
});

test('a save that never reaches the server keeps the dialog and the input', async ({ page }) => {
	await cutOff(page, 'createLink');
	const name = unique('Verloren');

	await openAddMenu(page, 'Link');
	const dialog = page.getByRole('dialog', { name: 'New link' });
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByLabel('URL').fill('http://127.0.0.1:59999/');
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();

	await expect(dialog.getByRole('alert')).toHaveText(
		'The server could not be reached. Nothing was saved.'
	);
	await expect(dialog).toBeVisible();
	await expect(dialog.getByLabel('Name')).toHaveValue(name);
	await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
});

test('the save button is busy while the server works', async ({ page }) => {
	let release!: () => void;
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route(
		(url) => url.search.includes('/saveSettings'),
		async (route) => {
			await held;
			await route.continue();
		}
	);

	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	const busy = dialog.getByRole('button', { name: 'Saving …' });
	await expect(busy).toBeDisabled();
	await expect(busy).toHaveAttribute('aria-busy', 'true');

	release();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();
});

test('a new order that cannot be saved is reported and rolled back', async ({ page }) => {
	const name = unique('Ungespeichert');
	await createCategory(page, name);
	const links = [unique('Eins'), unique('Zwei')];
	for (const link of links) await createLink(page, { name: link, category: name });
	const group = section(page, name);
	await setEditMode(page, true);
	await cutOff(page, 'reorderLinks');

	// Keyboard focus shows the move buttons; Enter presses one.
	await page.getByRole('button', { name: `Move ${links[1]} earlier` }).focus();
	await page.keyboard.press('Enter');

	await expect(page.getByRole('alert').filter({ hasText: 'could not be reached' })).toBeVisible();
	await expect.poll(() => order(group)).toEqual(links);
});
