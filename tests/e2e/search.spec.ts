import { expect, test } from '@playwright/test';
import { createCategory, createLink, openAddMenu, section, SELF_URL, setEditMode, tile, unique } from './fixtures';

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
	await setEditMode(page, true);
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

test('marks the result Enter opens and lets the arrow keys pick another', async ({ page }) => {
	const category = unique('Auswahl');
	const needle = unique('pfeil').replace(' ', '');
	await createCategory(page, category);
	const first = `${needle} eins`;
	const second = `${needle} zwei`;
	const target = new URL('/health', SELF_URL).href;
	await createLink(page, { name: first, category });
	await createLink(page, { name: second, url: target, category });
	const group = section(page, category);

	const search = page.getByLabel('Search links');
	await search.fill(needle);
	await expect(tile(group, first)).toHaveAttribute('data-selected', 'true');
	// Visibly marked, not just flagged: a ring colour lost to the tile's own ring once.
	await expect(tile(group, first)).toHaveCSS('outline-style', 'solid');
	await expect(search).toHaveAccessibleDescription(`Enter opens ${first}. Arrow keys choose another result.`);

	await search.press('ArrowDown');
	await expect(tile(group, second)).toHaveAttribute('data-selected', 'true');
	await expect(tile(group, first)).not.toHaveAttribute('data-selected');
	// The end of the list holds; it does not wrap around.
	await search.press('ArrowDown');
	await expect(tile(group, second)).toHaveAttribute('data-selected', 'true');

	const popup = page.waitForEvent('popup');
	await search.press('Enter');
	const opened = await popup;
	await opened.waitForLoadState();
	expect(opened.url()).toBe(target);
	await opened.close();

	await search.press('ArrowUp');
	await expect(tile(group, first)).toHaveAttribute('data-selected', 'true');
});

test('Enter opens the first result as shown, not as stored', async ({ page }) => {
	const category = unique('Sortiert');
	const needle = unique('ordnung').replace(' ', '');
	await createCategory(page, category);
	// Stored first, but sorted by name it comes second.
	await createLink(page, { name: `${needle} B`, category });
	await createLink(page, { name: `${needle} A`, category });
	const group = section(page, category);
	await setEditMode(page, true);
	await group.getByRole('button', { name: `Edit category ${category}` }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit category' });
	await dialog.getByLabel('Sort links').selectOption('name');
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();
	await setEditMode(page, false);

	await page.getByLabel('Search links').fill(needle);
	await expect(tile(group, `${needle} A`)).toHaveAttribute('data-selected', 'true');
});
