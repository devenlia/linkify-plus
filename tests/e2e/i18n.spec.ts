import { expect, test } from '@playwright/test';
import { PASSWORD } from '../../playwright.config';

// Runs against the second server started with LINKIFY_LANG=de (see
// playwright.config.ts). Every other spec covers the English default.

test('LINKIFY_LANG=de translates the whole app, server messages included', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/login/);
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page).toHaveTitle('Anmelden · Linkify+');

	await page.getByLabel('Passwort').fill('falsch');
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByRole('alert')).toHaveText('Falsches Passwort.');

	await page.getByLabel('Passwort').fill(PASSWORD);
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page).toHaveURL('/');

	// Hydrated components render in German too, not only the server HTML.
	await page.getByRole('button', { name: 'Einstellungen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Einstellungen' });
	await expect(dialog.getByText('Häufig benutzt')).toBeVisible();
	await expect(dialog.getByText('Kompakt', { exact: true })).toBeVisible();
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();

	await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
	await page.getByRole('main').getByRole('button', { name: 'Kategorie', exact: true }).click();
	const category = page.getByRole('dialog', { name: 'Neue Kategorie' });
	await category.getByLabel('Links sortieren').selectOption({ label: 'Meistgenutzt' });
	await category.getByRole('button', { name: 'Abbrechen' }).click();
});
