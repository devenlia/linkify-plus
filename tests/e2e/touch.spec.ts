import { expect, test } from '@playwright/test';
import { createCategory, createLink, order, section, tile, unique } from './fixtures';

test.describe('on a touch screen', () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

	test('edit and move controls show without hover', async ({ page }) => {
		await page.goto('/');
		const category = unique('Touch');
		const [one, two] = [unique('Eins'), unique('Zwei')];
		await createCategory(page, category);
		await createLink(page, { name: one, category });
		await createLink(page, { name: two, category });
		const group = section(page, category);

		// Nothing is hovered: a touch screen has no hover at all.
		await page.mouse.move(0, 0);
		await expect(group.getByRole('button', { name: `Edit ${one}` })).toHaveCSS('opacity', '1');
		await expect(group.getByRole('button', { name: `Add link to ${category}` })).toHaveCSS(
			'opacity',
			'1'
		);

		await page.getByRole('button', { name: 'Arrange' }).click();
		const later = group.getByRole('button', { name: `Move ${one} later` });
		await expect(later).toHaveCSS('opacity', '1');
		await later.tap();
		await expect.poll(() => order(section(page, category))).toEqual([two, one]);
	});
});

test('a click while arranging does not open the link', async ({ page, context }) => {
	await page.goto('/');
	const category = unique('Ruhig');
	const name = unique('Kachel');
	await createCategory(page, category);
	await createLink(page, { name, category });

	await page.getByRole('button', { name: 'Arrange' }).click();
	let opened = false;
	context.on('page', () => (opened = true));
	await tile(section(page, category), name).click();
	await page.waitForTimeout(500);
	expect(opened).toBe(false);
	await expect(section(page, category).getByText('Drag links here.')).toHaveCount(0);
	await page.getByRole('button', { name: 'Arrange' }).click();
});

test('an empty category invites a drop while arranging', async ({ page }) => {
	await page.goto('/');
	const category = unique('Leer');
	await createCategory(page, category);
	await expect(section(page, category).getByText('Drag links here.')).toHaveCount(0);
	await page.getByRole('button', { name: 'Arrange' }).click();
	await expect(section(page, category).getByText('Drag links here.')).toBeVisible();
	await page.getByRole('button', { name: 'Arrange' }).click();
});
