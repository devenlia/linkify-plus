import { expect, test } from '@playwright/test';
import { createCategory, createLink, openAddMenu, section, tile, unique } from './fixtures';

test.beforeEach(async ({ page }) => {
	await page.goto('/');
});

test('hides categories without hits instead of calling them empty', async ({ page }) => {
	const hit = unique('Treffer');
	const miss = unique('Leer');
	const needle = unique('nadel').replace(' ', '');
	await createCategory(page, hit);
	await createCategory(page, miss);
	await createLink(page, { name: needle, category: hit });
	await createLink(page, { name: unique('Heuhaufen'), category: miss });

	await page.getByLabel('Search links').fill(needle);
	await expect(tile(section(page, hit), needle)).toBeVisible();
	await expect(section(page, miss)).toHaveCount(0);
	await expect(page.getByText('Nothing here yet')).toHaveCount(0);

	// Esc clears the search and brings everything back.
	await page.getByLabel('Search links').press('Escape');
	await expect(section(page, miss)).toBeVisible();
});

test('says when nothing matches', async ({ page }) => {
	// Retried: a key pressed before the page has hydrated has no handler yet.
	await expect(async () => {
		await page.keyboard.press('/');
		await expect(page.getByLabel('Search links')).toBeFocused({ timeout: 500 });
	}).toPass();
	await page.keyboard.type('definitelynothere');
	await expect(page.getByText('No matches for “definitelynothere”.')).toBeVisible();
});

test('filters by tag, and says so when no link has all tags', async ({ page }) => {
	const tagA = unique('rot').replace(' ', '-');
	const tagB = unique('blau').replace(' ', '-');
	await openAddMenu(page, 'Manage tags');
	const tags = page.getByRole('dialog', { name: 'Manage tags' });
	for (const name of [tagA, tagB]) {
		await tags.getByPlaceholder('New tag').fill(name);
		await tags.getByRole('button', { name: 'Create', exact: true }).click();
		await expect(tags.getByLabel(`Name of ${name}`)).toBeVisible();
	}
	await tags.getByRole('button', { name: 'Close', exact: true }).click();

	const category = unique('Getaggt');
	const link = unique('Markiert');
	await createCategory(page, category);
	await createLink(page, { name: link, category });
	await tile(section(page, category), link).hover();
	await page.getByRole('button', { name: `Edit ${link}` }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit link' });
	await dialog.getByRole('button', { name: tagA }).click();
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();

	await page.getByRole('button', { name: tagA, exact: true }).click();
	await expect(tile(section(page, category), link)).toBeVisible();

	await page.getByRole('button', { name: tagB, exact: true }).click();
	await expect(page.getByText('No link has all of the selected tags.')).toBeVisible();
});
