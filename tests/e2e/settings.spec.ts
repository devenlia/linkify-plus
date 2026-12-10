import { expect, test, type Page } from '@playwright/test';
import { createCategory, createLink, order, section, SELF_URL, tile, unique } from './fixtures';

async function saveSettings(page: Page, choices: string[]) {
	await page.getByRole('button', { name: 'Einstellungen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Einstellungen' });
	await expect(dialog).toBeVisible();
	for (const choice of choices) await dialog.getByText(choice, { exact: true }).click();
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();
}

// All tests share one database, so every test here leaves the defaults behind.
test.afterEach(async ({ page }) => {
	await page.goto('/');
	await saveSettings(page, ['Kompakt', '1 Zeile', 'Automatisch']);
});

test('"Häufig benutzt" can be switched off', async ({ page, context }) => {
	await page.goto('/');
	const name = unique('Oft');
	await createLink(page, { name, url: SELF_URL });

	const popup = context.waitForEvent('page');
	await tile(page, name).first().click();
	await (await popup).close();
	await expect.poll(async () => {
		await page.reload();
		return page.getByRole('region', { name: 'Häufig benutzt' }).count();
	}).toBe(1);

	await saveSettings(page, ['Aus']);
	await expect(page.getByRole('region', { name: 'Häufig benutzt' })).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('region', { name: 'Häufig benutzt' })).toHaveCount(0);
});

test('the column layout still shows and edits links', async ({ page }) => {
	await page.goto('/');
	const category = unique('Spalte');
	const name = unique('Zeile');
	await createCategory(page, category);
	await createLink(page, { name, category });

	await saveSettings(page, ['Spalten']);
	const group = section(page, category);
	await expect(tile(group, name)).toBeVisible();

	await tile(group, name).hover();
	await group.getByRole('button', { name: `${name} bearbeiten` }).click();
	await expect(page.getByRole('dialog', { name: 'Link bearbeiten' })).toBeVisible();
});

test('a category can become a subcategory and sort its links by name', async ({ page }) => {
	await page.goto('/');
	const parent = unique('Eltern');
	const child = unique('Kind');
	await createCategory(page, parent);
	await createCategory(page, child);
	const [b, a] = [`B ${unique('Link')}`, `A ${unique('Link')}`];
	await createLink(page, { name: b, category: child });
	await createLink(page, { name: a, category: child });
	await expect.poll(() => order(section(page, child))).toEqual([b, a]);

	await section(page, child).getByRole('heading').hover();
	await page.getByRole('button', { name: `Kategorie ${child} bearbeiten` }).click();
	const dialog = page.getByRole('dialog', { name: 'Kategorie bearbeiten' });
	await dialog.getByLabel('Unterkategorie von').selectOption({ label: parent });
	await dialog.getByLabel('Links sortieren').selectOption({ label: 'Name (A–Z)' });
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();

	const nested = section(page, parent).getByRole('region', { name: child, exact: true });
	await expect(nested).toBeVisible();
	await expect.poll(() => order(nested)).toEqual([a, b]);
	await expect(nested.getByRole('heading', { level: 3 })).toHaveText(child);
});
