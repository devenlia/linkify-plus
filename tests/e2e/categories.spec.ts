import { expect, test } from '@playwright/test';
import { createCategory, createLink, section, tile, unique } from './fixtures';

test.beforeEach(async ({ page }) => {
	await page.goto('/');
});

async function openCategory(page: import('@playwright/test').Page, name: string) {
	await section(page, name).getByRole('heading').hover();
	await page.getByRole('button', { name: `Edit category ${name}` }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit category' });
	await expect(dialog).toBeVisible();
	return dialog;
}

test('renaming with Enter renames instead of deleting', async ({ page }) => {
	// Reported bug: the delete button was the form's first submit button, so
	// pressing Enter in the name field deleted the category.
	const name = unique('Server');
	const renamed = unique('Rechner');
	await createCategory(page, name);

	const dialog = await openCategory(page, name);
	await dialog.getByLabel('Name').fill(renamed);
	await dialog.getByLabel('Name').press('Enter');

	await expect(dialog).toBeHidden();
	await expect(section(page, renamed)).toBeVisible();
	await expect(section(page, name)).toHaveCount(0);

	await page.reload();
	await expect(section(page, renamed)).toBeVisible();
});

test('deleting asks first and keeps the links', async ({ page }) => {
	const name = unique('Alt');
	const link = unique('Überlebender');
	await createCategory(page, name);
	await createLink(page, { name: link, category: name });

	const dialog = await openCategory(page, name);
	await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
	// Nothing is gone yet.
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Really delete?' }).click();

	await expect(dialog).toBeHidden();
	await expect(section(page, name)).toHaveCount(0);
	await expect(tile(section(page, 'Uncategorized'), link)).toBeVisible();
});

test('an abandoned rename does not come back', async ({ page }) => {
	const name = unique('Stabil');
	await createCategory(page, name);

	const dialog = await openCategory(page, name);
	await dialog.getByLabel('Name').fill('Verworfen');
	await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

	await openCategory(page, name);
	await expect(dialog.getByLabel('Name')).toHaveValue(name);
});
