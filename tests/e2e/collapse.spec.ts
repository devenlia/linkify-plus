import { expect, test, type Page } from '@playwright/test';
import { createCategory, createLink, saveSettings, section, setEditMode, tile, unique } from './fixtures';

const heading = (page: Page, name: string) =>
	section(page, name).first().getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
	await page.goto('/');
});

test('a folded category stays folded after a reload and opens again', async ({ page }) => {
	const name = unique('Fold');
	const link = unique('Inside');
	await createCategory(page, name);
	await createLink(page, { name: link, category: name });

	await expect(heading(page, name)).toHaveAttribute('aria-expanded', 'true');
	await heading(page, name).click();
	await expect(heading(page, name)).toHaveAttribute('aria-expanded', 'false');
	await expect(tile(section(page, name), link)).toHaveCount(0);

	// The server already renders it folded, so nothing flashes open first.
	const html = await (await page.request.get('/')).text();
	expect(html).toContain('aria-expanded="false"');
	await page.reload();
	await expect(heading(page, name)).toHaveAttribute('aria-expanded', 'false');
	await expect(tile(section(page, name), link)).toHaveCount(0);

	await heading(page, name).press('Enter');
	await expect(tile(section(page, name), link)).toBeVisible();
	await page.reload();
	await expect(tile(section(page, name), link)).toBeVisible();
});

test('search and edit mode show what is folded away', async ({ page }) => {
	const name = unique('Fold');
	const link = unique('Hidden');
	await createCategory(page, name);
	await createLink(page, { name: link, category: name });
	await heading(page, name).click();
	await expect(tile(section(page, name), link)).toHaveCount(0);

	const search = page.getByRole('searchbox');
	await search.fill(link);
	await expect(tile(section(page, name), link)).toBeVisible();
	await search.fill('');
	await expect(tile(section(page, name), link)).toHaveCount(0);

	await setEditMode(page, true);
	await expect(section(page, name).getByText(link)).toBeVisible();
	await setEditMode(page, false);
	await expect(tile(section(page, name), link)).toHaveCount(0);
});

test('a parent hides its subcategories, a subcategory only itself', async ({ page }) => {
	const parent = unique('Parent');
	const child = unique('Child');
	const outer = unique('Outer');
	const inner = unique('Inner');
	await createCategory(page, parent);
	await setEditMode(page, true);
	await page.getByRole('button', { name: `Add subcategory to ${parent}` }).click();
	const dialog = page.getByRole('dialog', { name: 'New category' });
	await dialog.getByLabel('Name').fill(child);
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();
	await createLink(page, { name: outer, category: parent });
	await createLink(page, { name: inner, category: child });

	await heading(page, child).click();
	await expect(tile(page, inner)).toHaveCount(0);
	await expect(tile(section(page, parent), outer)).toBeVisible();

	await heading(page, parent).click();
	await expect(section(page, child)).toHaveCount(0);
	await expect(tile(section(page, parent), outer)).toHaveCount(0);

	// Opening the parent brings the subcategory back the way it was.
	await heading(page, parent).click();
	await expect(heading(page, child)).toHaveAttribute('aria-expanded', 'false');
});

test('folding a card in the column view moves no other card sideways', async ({ page }) => {
	const names = [unique('One'), unique('Two'), unique('Three'), unique('Four')];
	for (const name of names) await createCategory(page, name);
	await createLink(page, { name: unique('Row'), category: names[0] });
	await createLink(page, { name: unique('Row'), category: names[0] });
	await saveSettings(page, ['Columns']);

	const lefts = () =>
		page.locator('main section').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().left));
	const before = await lefts();
	await heading(page, names[0]).click();
	await expect(heading(page, names[0])).toHaveAttribute('aria-expanded', 'false');
	expect(await lefts()).toEqual(before);
});
