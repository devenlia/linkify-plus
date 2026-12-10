import { expect, test } from '@playwright/test';
import {
	createCategory,
	createLink,
	DEAD_URL,
	editLink,
	openAddMenu,
	section,
	SELF_TITLE,
	SELF_URL,
	tile,
	unique
} from './fixtures';

test.beforeEach(async ({ page }) => {
	await page.goto('/');
});

test('takes title and favicon from the page', async ({ page }) => {
	const category = await createCategory(page, unique('Selbst'));

	await openAddMenu(page, 'Link');
	const dialog = page.getByRole('dialog', { name: 'New link' });
	await dialog.getByLabel('URL').fill(SELF_URL);
	await dialog.getByLabel('URL').blur();
	await expect(dialog.getByLabel('Name')).toHaveValue(SELF_TITLE);
	await expect(dialog.locator('img[src^="/icons/"]')).toBeVisible();

	await dialog.getByLabel('Category').selectOption({ label: (await category.getByRole('heading').textContent())!.trim() });
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();
	await expect(tile(category, SELF_TITLE).locator('img[src^="/icons/"]')).toBeVisible();
});

test('explains why there is no favicon', async ({ page }) => {
	await openAddMenu(page, 'Link');
	const dialog = page.getByRole('dialog', { name: 'New link' });
	await dialog.getByLabel('URL').fill(DEAD_URL);
	await dialog.getByLabel('URL').blur();
	await expect(dialog.getByText('Connection refused.', { exact: false })).toBeVisible();
});

test('Enter in the edit dialog saves the link', async ({ page }) => {
	// Enter used to trigger "Reload icon" (auto mode) or "Delete" (other
	// modes), whichever submit button came first in the form.
	const category = await createCategory(page, unique('Enter'));
	const name = unique('Alt');
	const renamed = unique('Neu');
	await createLink(page, { name, category: (await category.getByRole('heading').textContent())!.trim() });

	for (const mode of ['Automatic', 'Symbol', 'Logo']) {
		const current = (await tile(category, name).count()) ? name : renamed;
		const next = current === name ? renamed : name;
		const dialog = await editLink(page, category, current);
		await dialog.getByRole('button', { name: mode, exact: true }).click();
		await dialog.getByLabel('Name').fill(next);
		await dialog.getByLabel('Name').press('Enter');

		await expect(dialog).toBeHidden();
		await expect(tile(category, next)).toBeVisible();
	}
});

test('reloading the icon keeps the dialog and the edit in progress', async ({ page }) => {
	const category = await createCategory(page, unique('Icon'));
	const name = unique('Dienst');
	await createLink(page, {
		name,
		url: SELF_URL,
		category: (await category.getByRole('heading').textContent())!.trim()
	});

	const dialog = await editLink(page, category, name);
	await dialog.getByLabel('Name').fill('Noch nicht gespeichert');
	await dialog.getByRole('button', { name: 'Reload icon' }).click();

	await expect(dialog.getByRole('button', { name: 'Reload icon' })).toBeEnabled();
	await expect(dialog).toBeVisible();
	await expect(dialog.getByLabel('Name')).toHaveValue('Noch nicht gespeichert');
	await expect(dialog.locator('img[src^="/icons/"]')).toBeVisible();
});

test('deleting asks first', async ({ page }) => {
	const category = await createCategory(page, unique('Weg'));
	const name = unique('Löschkandidat');
	await createLink(page, { name, category: (await category.getByRole('heading').textContent())!.trim() });

	const dialog = await editLink(page, category, name);
	await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(tile(category, name)).toBeVisible();

	await dialog.getByRole('button', { name: 'Really delete?' }).click();
	await expect(dialog).toBeHidden();
	await expect(tile(category, name)).toHaveCount(0);
});

test('picks a symbol from the icon library', async ({ page }) => {
	const category = await createCategory(page, unique('Symbol'));
	const name = unique('Datenbank');
	await createLink(page, { name, category: (await category.getByRole('heading').textContent())!.trim() });

	const dialog = await editLink(page, category, name);
	await dialog.getByRole('button', { name: 'Symbol', exact: true }).click();
	await dialog.getByRole('button', { name: 'Choose symbol' }).click();

	const picker = page.getByRole('dialog', { name: 'Choose icon' });
	await picker.getByLabel('Search icons').fill('datenbank');
	await picker.getByTitle('lucide:database', { exact: true }).click();
	await expect(picker).toBeHidden();

	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();
	await expect(tile(category, name).locator('svg')).toBeVisible();
});

test('the tile shows up under its category right away', async ({ page }) => {
	const name = unique('Lose');
	await createLink(page, { name });
	await expect(tile(section(page, 'Uncategorized'), name)).toBeVisible();
});
