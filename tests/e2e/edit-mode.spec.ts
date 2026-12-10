import { devices, expect, test } from '@playwright/test';
import { createCategory, createLink, section, setEditMode, tile, unique } from './fixtures';

test.describe('desktop', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
	});

	test('outside edit mode the dashboard only launches links', async ({ page }) => {
		const category = unique('Ruhig');
		const name = unique('Start');
		await createCategory(page, category);
		await createLink(page, { name, category });
		const group = section(page, category);

		await tile(group, name).hover();
		await expect(group.getByRole('button', { name: `Edit ${name}` })).toHaveCount(0);
		await expect(group.getByRole('button', { name: `Edit category ${category}` })).toHaveCount(0);
		await expect(group.getByRole('button', { name: `Add link to ${category}` })).toHaveCount(0);
		await expect(page.getByRole('banner').getByRole('button', { name: 'Add' })).toHaveCount(0);
	});

	test('edit mode puts adding, editing and arranging in one place', async ({ page }) => {
		const category = unique('Alles');
		const [one, two] = [unique('Eins'), unique('Zwei')];
		await createCategory(page, category);
		await createLink(page, { name: one, category });
		await createLink(page, { name: two, category });
		const group = section(page, category);

		await setEditMode(page, true);
		await expect(page.getByText('Click a link to edit it, drag it to move it.')).toBeVisible();
		await expect(group.getByRole('button', { name: `Edit ${one}` })).toBeVisible();
		await expect(group.getByRole('button', { name: `Edit category ${category}` })).toBeVisible();
		await expect(group.getByRole('button', { name: 'Move category up' })).toBeVisible();
		await expect(group.getByRole('button', { name: `Add link to ${category}` })).toBeVisible();
		await expect(page.getByRole('main').getByRole('button', { name: 'Category', exact: true })).toBeVisible();

		// A click edits instead of opening the link.
		await tile(group, one).click();
		const dialog = page.getByRole('dialog', { name: 'Edit link' });
		await expect(dialog.getByLabel('Name')).toHaveValue(one);
		await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
		await expect(dialog).toBeHidden();

		// Esc leaves the mode once no dialog is open.
		await page.keyboard.press('Escape');
		await expect(page.getByRole('banner').getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
		await expect(group.getByRole('button', { name: `Edit ${one}` })).toHaveCount(0);
	});

	test('a sorted category says why its links cannot be dragged', async ({ page }) => {
		const category = unique('Sortiert');
		await createCategory(page, category);
		await setEditMode(page, true);
		const group = section(page, category);
		await group.getByRole('button', { name: `Edit category ${category}` }).click();
		const dialog = page.getByRole('dialog', { name: 'Edit category' });
		await dialog.getByLabel('Sort links').selectOption('name');
		await dialog.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(dialog).toBeHidden();

		await expect(group.getByText('Sorted: Name (A–Z)')).toBeVisible();
	});
});

test.describe('touch', () => {
	const { defaultBrowserType: _, ...pixel } = devices['Pixel 7'];
	test.use(pixel);

	test('edit controls show without hover, and links move with buttons', async ({ page }) => {
		await page.goto('/');
		const category = unique('Touch');
		const [one, two] = [unique('Eins'), unique('Zwei')];
		await createCategory(page, category);
		await createLink(page, { name: one, category });
		await createLink(page, { name: two, category });
		const group = section(page, category);

		await setEditMode(page, true);
		await expect(group.getByRole('button', { name: `Edit ${one}` })).toBeInViewport();
		const later = group.getByRole('button', { name: `Move ${one} later` });
		await expect(later).toHaveCSS('opacity', '1');
		await later.click();
		await expect
			.poll(() => group.locator('a[href] [data-link-name]').allTextContents())
			.toEqual([two, one]);
	});
});
