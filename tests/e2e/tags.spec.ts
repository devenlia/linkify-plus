import { expect, test } from '@playwright/test';
import { openAddMenu, unique } from './fixtures';

test.beforeEach(async ({ page }) => {
	await page.goto('/');
});

test('a duplicate name is refused instead of recolouring the existing tag', async ({ page }) => {
	const name = unique('Media').replace(' ', '-');
	await openAddMenu(page, 'Tags verwalten');
	const dialog = page.getByRole('dialog', { name: 'Tags verwalten' });

	await dialog.getByPlaceholder('Neuer Tag').fill(name);
	await dialog.getByRole('button', { name: 'Anlegen' }).click();
	const swatch = dialog.getByRole('button', { name: `Farbe von ${name} ändern` });
	await expect(swatch).toBeVisible();
	const color = await swatch.getAttribute('style');

	// Same name in another case, with whatever colour the dice show now.
	await dialog.getByRole('button', { name: 'Andere Farbe würfeln' }).click();
	await dialog.getByPlaceholder('Neuer Tag').fill(name.toUpperCase());
	await dialog.getByRole('button', { name: 'Anlegen' }).click();

	await expect(dialog.getByRole('alert')).toHaveText(`Den Tag „${name.toUpperCase()}“ gibt es schon.`);
	await page.reload();
	await openAddMenu(page, 'Tags verwalten');
	await expect(dialog.getByRole('button', { name: `Farbe von ${name} ändern` })).toHaveAttribute(
		'style',
		color!
	);
});

test('renames and recolours a tag', async ({ page }) => {
	const name = unique('alt').replace(' ', '-');
	const renamed = unique('neu').replace(' ', '-');
	await openAddMenu(page, 'Tags verwalten');
	const dialog = page.getByRole('dialog', { name: 'Tags verwalten' });

	await dialog.getByPlaceholder('Neuer Tag').fill(name);
	await dialog.getByRole('button', { name: 'Anlegen' }).click();

	const input = dialog.getByLabel(`Name von ${name}`);
	await input.fill(renamed);
	await input.press('Enter');
	await expect(dialog.getByLabel(`Name von ${renamed}`)).toBeVisible();

	await dialog.getByRole('button', { name: `Farbe von ${renamed} ändern` }).click();
	await dialog.getByRole('button', { name: 'Farbe #22c55e' }).click();
	await expect(dialog.getByRole('button', { name: `Farbe von ${renamed} ändern` })).toHaveCSS(
		'background-color',
		'rgb(34, 197, 94)'
	);
});

test('deleting a tag asks first', async ({ page }) => {
	const name = unique('weg').replace(' ', '-');
	await openAddMenu(page, 'Tags verwalten');
	const dialog = page.getByRole('dialog', { name: 'Tags verwalten' });
	await dialog.getByPlaceholder('Neuer Tag').fill(name);
	await dialog.getByRole('button', { name: 'Anlegen' }).click();

	await dialog.getByRole('button', { name: `${name} löschen` }).click();
	await dialog.getByRole('button', { name: 'Wirklich?' }).click();
	await expect(dialog.getByLabel(`Name von ${name}`)).toHaveCount(0);
});
