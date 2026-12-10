import { expect, test } from '@playwright/test';
import { openAddMenu, unique } from './fixtures';

test.beforeEach(async ({ page }) => {
	await page.goto('/');
});

test('a duplicate name is refused instead of recolouring the existing tag', async ({ page }) => {
	const name = unique('Media').replace(' ', '-');
	await openAddMenu(page, 'Manage tags');
	const dialog = page.getByRole('dialog', { name: 'Manage tags' });

	await dialog.getByPlaceholder('New tag').fill(name);
	await dialog.getByRole('button', { name: 'Create', exact: true }).click();
	const swatch = dialog.getByRole('button', { name: `Change colour of ${name}` });
	await expect(swatch).toBeVisible();
	const color = await swatch.getAttribute('style');

	// Same name in another case, with whatever colour the dice show now.
	await dialog.getByRole('button', { name: 'Pick another colour' }).click();
	await dialog.getByPlaceholder('New tag').fill(name.toUpperCase());
	await dialog.getByRole('button', { name: 'Create', exact: true }).click();

	await expect(dialog.getByRole('alert')).toHaveText(`The tag “${name.toUpperCase()}” already exists.`);
	await page.reload();
	await openAddMenu(page, 'Manage tags');
	await expect(dialog.getByRole('button', { name: `Change colour of ${name}` })).toHaveAttribute(
		'style',
		color!
	);
});

test('renames and recolours a tag', async ({ page }) => {
	const name = unique('alt').replace(' ', '-');
	const renamed = unique('neu').replace(' ', '-');
	await openAddMenu(page, 'Manage tags');
	const dialog = page.getByRole('dialog', { name: 'Manage tags' });

	await dialog.getByPlaceholder('New tag').fill(name);
	await dialog.getByRole('button', { name: 'Create', exact: true }).click();

	const input = dialog.getByLabel(`Name of ${name}`);
	await input.fill(renamed);
	await input.press('Enter');
	await expect(dialog.getByLabel(`Name of ${renamed}`)).toBeVisible();

	await dialog.getByRole('button', { name: `Change colour of ${renamed}` }).click();
	await dialog.getByRole('button', { name: 'Colour #22c55e' }).click();
	await expect(dialog.getByRole('button', { name: `Change colour of ${renamed}` })).toHaveCSS(
		'background-color',
		'rgb(34, 197, 94)'
	);
});

test('deleting a tag asks first', async ({ page }) => {
	const name = unique('weg').replace(' ', '-');
	await openAddMenu(page, 'Manage tags');
	const dialog = page.getByRole('dialog', { name: 'Manage tags' });
	await dialog.getByPlaceholder('New tag').fill(name);
	await dialog.getByRole('button', { name: 'Create', exact: true }).click();

	await dialog.getByRole('button', { name: `Delete ${name}` }).click();
	await dialog.getByRole('button', { name: 'Really?' }).click();
	await expect(dialog.getByLabel(`Name of ${name}`)).toHaveCount(0);
});
